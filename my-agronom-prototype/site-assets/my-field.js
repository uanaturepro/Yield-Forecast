import {
  calculate,
  estimateSowingWaterReserve,
  estimateWorksheetCornWater,
  parseCoordinates,
  recommendCornSowingDate
} from './model.js';

const $ = id => document.getElementById(id);
const timezone = 'Europe/Kyiv';
const dayMs = 86400000;
const defaultCoordinates = { latitude: 50.258679, longitude: 34.043516 };
const locationKey = 'yield-forecast-field-location';
const soilCacheKey = 'yield-forecast-soil-cache-v2-openlandmap';
const fmt = value => new Date(`${value}T00:00:00Z`).toLocaleDateString('uk-UA', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
});
const addDays = (value, count) => new Date(Date.parse(`${value}T00:00:00Z`) + count * dayMs).toISOString().slice(0, 10);

function readCoordinates() {
  try {
    const saved = JSON.parse(localStorage.getItem(locationKey));
    if (Number.isFinite(saved?.latitude) && Number.isFinite(saved?.longitude)
      && Math.abs(saved.latitude) <= 90 && Math.abs(saved.longitude) <= 180) return saved;
  } catch {}
  return defaultCoordinates;
}

let coordinates = readCoordinates();
let stageData;
let requestNumber = 0;
let latestWeatherData = null;
let aiReviewDate = null;
let aiDateFollowsField = true;
let planPeriod = '10';
const weatherCache = new Map();

function setStatus(text, isError = false) {
  const node = $('field-weather-status');
  node.textContent = text;
  node.classList.toggle('is-error', isError);
}

async function requestWeather(base, latitude, longitude, startDate, endDate) {
  const url = new URL('/api/weather', window.location.origin);
  for (const [key, value] of Object.entries({
    latitude, longitude, start_date: startDate, end_date: endDate,
    daily: 'temperature_2m_mean,temperature_2m_min,temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration',
    temperature_unit: 'celsius', timezone,
    source: base.includes('archive-api') ? 'archive' : 'forecast'
  })) url.searchParams.set(key, value);
  const cacheKey = url.toString();
  if (!weatherCache.has(cacheKey)) weatherCache.set(cacheKey, fetch(cacheKey).then(async response => {
    const body = await response.json();
    if (!response.ok || body.error) throw Error(body.reason || 'Сервіс погоди тимчасово недоступний.');
    return (body.daily?.time || []).map((date, index) => ({
      date,
      temperature: body.daily.temperature_2m_mean?.[index],
      temperatureMin: body.daily.temperature_2m_min?.[index],
      temperatureMax: body.daily.temperature_2m_max?.[index],
      rain: body.daily.precipitation_sum?.[index],
      et0: body.daily.et0_fao_evapotranspiration?.[index]
    })).filter(day => Number.isFinite(day.temperature));
  }).catch(error => { weatherCache.delete(cacheKey); throw error; }));
  return weatherCache.get(cacheKey);
}

async function loadWeather(year, latitude, longitude) {
  const seasonStart = `${year}-04-01`;
  const seasonEnd = `${year}-09-30`;
  const days = await requestWeather(
    'https://archive-api.open-meteo.com/v1/archive', latitude, longitude, seasonStart, seasonEnd
  );
  return { days, seasonStart, availableThrough: seasonEnd };
}

function technologyCopy() {
  const copy = {
    intensive: 'Оригінальні преміум-препарати, повний захист і інтенсивне живлення. Орієнтовний рівень урожайності 10,5–13,0+ т/га.',
    classic: 'Базові оригінальні або пост-патентні препарати та базове живлення. Орієнтовний рівень урожайності 7,5–10,0 т/га.',
    budget: 'Бюджетні генерики, мінімум ресурсів. Орієнтовний рівень урожайності 6,0–7,5 т/га.'
  };
  $('field-technology-note').textContent = copy[$('field-technology').value];
}

function acidityBand(ph) {
  if (ph < 4.5) return 'сильнокислий';
  if (ph <= 5) return 'кислий';
  if (ph <= 5.5) return 'слабокислий';
  if (ph <= 6.5) return 'близький до нейтрального / слабокислий';
  if (ph <= 7.2) return 'нейтральний';
  if (ph <= 7.5) return 'лужний';
  return 'сильнолужний';
}

function acidityImpact(ph) {
  if (ph < 4.5) return 'Сильне пригнічення росту, токсичність Al і Mn, слабке засвоєння поживних речовин. Критично погано.';
  if (ph <= 5) return 'Значне пригнічення коренів, великі втрати врожаю (30–50 %). Погано.';
  if (ph <= 5.5) return 'Помітне зниження врожайності (15–30 %), погіршене живлення фосфором і молібденом. Незадовільно.';
  if (ph <= 6.5) return 'Працює, але не оптимально. Робочий діапазон 6,0–6,5. Для максимальної продуктивності потрібно знизити кислотність.';
  if (ph <= 7.2) return 'Оптимальний діапазон, максимальна продуктивність. Відмінно.';
  if (ph <= 7.5) return 'Добре, можливий легкий дефіцит Zn і Mn.';
  return 'Задовільно, можливий дефіцит мікроелементів (Zn, Mn, Fe).';
}

function organicMatterBand(value) {
  if (value < 11) return 'дуже низький';
  if (value <= 20) return 'низький';
  if (value <= 30) return 'середній';
  if (value <= 40) return 'підвищений';
  if (value <= 50) return 'високий';
  return 'дуже високий';
}

async function loadSoil() {
  const status = $('field-soil-status');
  status.textContent = 'Оновлюю оцінки ґрунту…';
  status.classList.remove('is-error');
  status.hidden = false;
  $('field-soil-values').hidden = true;
  const key = `${coordinates.latitude.toFixed(6)},${coordinates.longitude.toFixed(6)}`;
  try {
    const cached = JSON.parse(localStorage.getItem(soilCacheKey) || 'null');
    if (cached?.coordinates === key && Date.now() - cached.savedAt < 86400000 && cached.data) {
      renderSoil(cached.data);
      return;
    }
  } catch {}
  try {
    const response = await fetch(`/api/soil?lat=${coordinates.latitude}&lon=${coordinates.longitude}`);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(result.error === 'soil_rate_limited'
      ? 'Сервіс ґрунтових карт тимчасово обмежив запити.'
      : 'Не вдалося отримати оцінку ґрунту для цих координат.');
    renderSoil(result);
    try { localStorage.setItem(soilCacheKey, JSON.stringify({ coordinates: key, savedAt: Date.now(), data: result })); } catch {}
  } catch (error) {
    status.textContent = error.message;
    status.classList.add('is-error');
    status.hidden = false;
  }
}

function renderSoil(result) {
  const soc = result.properties?.soc?.[0];
  const ph = result.properties?.phh2o?.[0];
  const row = $('field-soil-row');
  row.replaceChildren();
  const values = [
    Number.isFinite(soc) ? `${soc.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} г/кг` : '—',
    Number.isFinite(soc) ? organicMatterBand(soc) : '—',
    Number.isFinite(ph) ? ph.toLocaleString('uk-UA', { maximumFractionDigits: 1 }) : '—',
    Number.isFinite(ph) ? acidityBand(ph) : '—'
  ];
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }
  $('field-soil-impact-text').textContent = Number.isFinite(ph)
    ? acidityImpact(ph)
    : 'модельне значення pH не отримано.';
  $('field-soil-values').hidden = false;
  $('field-soil-status').hidden = true;
}

function moistureStatus(value) {
  if (value < 35) return { text: 'Критичний дефіцит (<35 мм)', className: 'critical' };
  if (value < 70) return { text: 'Помірний стрес (35–70 мм)', className: 'moderate' };
  return { text: 'Оптимально (70–120+ мм)', className: 'optimal' };
}

function renderWaterChart(points, sowingDate, reviewDate) {
  const svg = $('field-water-chart');
  svg.replaceChildren();
  const width = 1000, height = 460, left = 54, right = 18, top = 18, bottom = 44;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const y = value => top + (120 - value) / 120 * plotHeight;
  const x = index => left + (points.length <= 1 ? 0 : index * plotWidth / (points.length - 1));
  const add = (name, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    svg.append(node);
    return node;
  };
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Щоденна зміна запасу продуктивної вологи від сівби до дати моніторингу');
  add('rect', { x: left, y: y(120), width: plotWidth, height: y(70) - y(120), fill: '#eaf2e6' });
  add('rect', { x: left, y: y(70), width: plotWidth, height: y(35) - y(70), fill: '#faf5e3' });
  add('rect', { x: left, y: y(35), width: plotWidth, height: y(0) - y(35), fill: '#f7eae6' });
  for (const mark of [0, 35, 70, 120]) {
    add('line', { x1: left, x2: width - right, y1: y(mark), y2: y(mark), stroke: mark === 35 || mark === 70 ? '#aab5a5' : '#c7d0c4', 'stroke-width': 1, 'stroke-dasharray': mark === 0 || mark === 120 ? '0' : '5 7' });
    const label = add('text', { x: left - 12, y: y(mark) + 5, 'text-anchor': 'end', fill: '#607064', 'font-size': 16 });
    label.textContent = String(mark);
  }
  if (points.length) {
    const last = points.at(-1);
    const state = moistureStatus(last.storageMm);
    const current = $('field-chart-current');
    current.textContent = `${last.storageMm.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} мм · ${state.text.split(' (')[0]}`;
    current.parentElement.className = `chart-current ${state.className}`;
    const d = points.map((point, index) => `${index ? 'L' : 'M'} ${x(index).toFixed(1)} ${y(point.storageMm).toFixed(1)}`).join(' ');
    add('path', { d, fill: 'none', stroke: '#20382d', 'stroke-width': 4.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    add('circle', { cx: x(0), cy: y(points[0].storageMm), r: 4, fill: '#fff', stroke: '#728b69', 'stroke-width': 2 });
    add('circle', { cx: x(points.length - 1), cy: y(last.storageMm), r: 7, fill: '#20382d', stroke: '#fff', 'stroke-width': 3 });
  }
  const start = add('text', { x: left, y: height - 7, fill: '#607064', 'font-size': 16 });
  start.textContent = fmt(sowingDate);
  const end = add('text', { x: width - right, y: height - 7, 'text-anchor': 'end', fill: '#607064', 'font-size': 16 });
  end.textContent = fmt(reviewDate);
}

function renderDynamics(weather, sowingDate, reviewDate) {
  const result = calculate(weather, stageData.stages, sowingDate, reviewDate);
  const body = $('field-dynamics-rows');
  body.replaceChildren();
  let lastStage = null;
  for (const day of result.timeline) {
    if (day.stage.bbch === lastStage) continue;
    lastStage = day.stage.bbch;
    const row = document.createElement('tr');
    const values = [fmt(day.date), day.gdd.toLocaleString('uk-UA', { maximumFractionDigits: 1 })];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    const phaseCell = document.createElement('td');
    phaseCell.className = 'phase-cell';
    const phaseCode = document.createElement('span');
    phaseCode.className = 'phase-code';
    phaseCode.textContent = `BBCH ${String(day.stage.bbch).padStart(2, '0')}`;
    const phaseName = document.createElement('span');
    phaseName.className = 'phase-name';
    phaseName.textContent = day.stage.name;
    phaseCell.append(phaseCode, phaseName);
    row.append(phaseCell);
    body.append(row);
  }
}

function renderAiPlan(weather, sowingDate, reviewDate) {
  if (!weather || !stageData || !sowingDate || !reviewDate) return;
  const current = calculate(weather, stageData.stages, sowingDate, reviewDate);
  const content = $('ai-plan-content');
  content.replaceChildren();
  if (!current.stage) {
    content.innerHTML = '<div class="ai-plan-empty">Перевірте дату сівби й доступність погодних даних.</div>';
    return;
  }
  const actions = stageData.stages.filter(stage => stage.action && stage.action !== '—');
  const tasks = [];
  const currentAction = actions.find(stage => stage.bbch === current.stage.bbch);
  tasks.push({ stage: currentAction || current.stage, current: true, noAction: !currentAction, date: reviewDate });
  const seasonEnd = `${reviewDate.slice(0, 4)}-09-30`;
  const endDate = planPeriod === 'season' ? seasonEnd : [addDays(reviewDate, Number(planPeriod)), seasonEnd].sort()[0];
  const projected = calculate(weather, stageData.stages, sowingDate, endDate);
  for (const stage of actions) {
    if (stage.threshold <= current.gdd) continue;
    const reached = projected.timeline.find(day => day.date > reviewDate && day.stage.bbch === stage.bbch);
    if (reached) tasks.push({ stage, current: false, date: reached.date });
  }
  tasks.sort((a, b) => Number(b.current) - Number(a.current) || a.date.localeCompare(b.date));
  if (!tasks.length) {
    content.innerHTML = '<div class="ai-plan-empty">На цей період нових операцій за технологічною картою не заплановано.</div>';
    return;
  }
  const createTask = (task, featured = false) => {
    const card = document.createElement('article');
    card.className = featured ? 'ai-featured-task' : 'ai-operation-row';
    if (featured) {
      const label = document.createElement('span');
      label.className = 'ai-task-label';
      label.textContent = task.current ? 'Дія для поточної фази' : 'Найближча дія';
      card.append(label);
      const meta = document.createElement('div');
      meta.className = 'ai-task-meta';
      const date = document.createElement(task.current ? 'label' : 'span');
      date.className = task.current ? 'ai-task-date ai-task-date-picker' : 'ai-task-date';
      if (task.current) {
        const prefix = document.createElement('span');
        prefix.textContent = 'На';
        const input = document.createElement('input');
        input.type = 'date';
        input.value = task.date;
        input.min = sowingDate;
        input.max = `${reviewDate.slice(0, 4)}-09-30`;
        input.setAttribute('aria-label', 'Дата оцінки для поточної фази');
        input.addEventListener('change', () => {
          const picked = input.value;
          if (!picked || picked < sowingDate) { input.value = aiReviewDate || reviewDate; return; }
          aiReviewDate = picked;
          aiDateFollowsField = false;
          renderAiPlan(weather, sowingDate, picked);
        });
        date.append(prefix, input);
      } else {
        date.textContent = `Орієнтовно · ${fmt(task.date)}`;
      }
      const stage = document.createElement('span');
      stage.className = 'ai-task-stage';
      const stageCode = String(task.stage.bbch).padStart(2, '0');
      stage.textContent = task.current ? `Кукурудза · BBCH ${stageCode} · ${task.stage.name}` : `BBCH ${stageCode}`;
      meta.append(date, stage);
      card.append(meta);
      if (task.current) {
        const hint = document.createElement('p');
        hint.className = 'ai-task-date-hint';
        hint.textContent = 'Дату оцінки можна змінити в календарі.';
        card.append(hint);
      }
      const title = document.createElement('h3');
      const description = document.createElement('p');
      const separator = task.stage.action?.indexOf(':') ?? -1;
      if (task.noAction) {
        title.textContent = 'Для цієї фази окрему дію не задано';
        description.textContent = task.stage.name;
      } else {
        title.textContent = separator > 0 ? task.stage.action.slice(0, separator).trim() : task.stage.action;
        description.textContent = separator > 0 ? task.stage.action.slice(separator + 1).trim() : task.stage.name;
      }
      card.append(title, description);
      return card;
    }
    const date = document.createElement('div');
    date.className = 'ai-operation-date';
    date.textContent = fmt(task.date);
    const body = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = `BBCH ${String(task.stage.bbch).padStart(2, '0')} · ${task.stage.name}`;
    const description = document.createElement('p');
    description.textContent = task.stage.action;
    body.append(title, description);
    card.append(date, body);
    return card;
  };
  content.append(createTask(tasks[0], true));
  if (tasks.length > 1) {
    const heading = document.createElement('h2');
    heading.className = 'ai-list-heading';
    heading.textContent = 'Далі за планом';
    const list = document.createElement('div');
    list.className = 'ai-plan-list';
    for (const task of tasks.slice(1)) list.append(createTask(task));
    content.append(heading, list);
  }
}

function renderResults(weather, seasonStart, availableThrough) {
  const sowingDate = $('field-sowing').value;
  const reviewDate = $('field-monitoring').value;
  if (!sowingDate || !reviewDate || sowingDate > reviewDate) throw Error('Виберіть коректні дати: моніторинг не раніше фактичної сівби.');
  if (reviewDate > availableThrough) throw Error(`Погода доступна до ${fmt(availableThrough)}. Виберіть дату моніторингу в межах доступного періоду.`);
  const required = new Set();
  for (let date = seasonStart; date <= reviewDate; date = addDays(date, 1)) required.add(date);
  const available = new Set(weather.map(day => day.date));
  if ([...required].some(date => !available.has(date))) throw Error('За цей період бракує погодних даних, тому динаміку рослин не розраховано.');

  const year = reviewDate.slice(0, 4);
  const seasonEnd = `${year}-09-30`;
  if (aiDateFollowsField || !aiReviewDate || aiReviewDate.slice(0, 4) !== year || aiReviewDate < sowingDate) aiReviewDate = reviewDate;
  const waterStart = `${year}-04-01`;
  const waterEnd = `${year}-09-30` < availableThrough ? `${year}-09-30` : availableThrough;
  const water = estimateWorksheetCornWater(weather, waterStart, waterEnd);
  if (!water) throw Error('Не вдалося розрахувати водний баланс за доступними погодними даними.');
  const waterDay = water.timeline.find(day => day.date === reviewDate);
  if (!waterDay) throw Error('Для цієї дати немає оцінки водного балансу.');
  latestWeatherData = weather;

  $('field-recommended-sowing').value = 'Обчислюю…';
  const sowingWater = estimateSowingWaterReserve(weather, sowingDate);
  const recommendation = sowingWater
    ? recommendCornSowingDate(weather, sowingWater.timeline, sowingDate)
    : null;
  $('field-recommended-sowing').value = recommendation ? fmt(recommendation) : 'Не знайдено';

  $('field-water-asof').textContent = `Оцінка станом на ${fmt(reviewDate)}`;
  $('field-water-storage').textContent = waterDay.storageMm.toLocaleString('uk-UA', { maximumFractionDigits: 1 });
  const status = moistureStatus(waterDay.storageMm);
  $('field-water-category').textContent = status.text;
  $('field-water-reserve').className = `water-reserve ${status.className}`;
  $('field-water-balance').textContent = `${waterDay.dailyBalance > 0 ? '+' : ''}${waterDay.dailyBalance.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} мм/день`;
  $('field-water-balance-note').textContent = `Опади ${waterDay.rain.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} мм − ETc ${waterDay.etc.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} мм`;
  $('field-temperature-stress').textContent = waterDay.temperatureMin < 4
    ? `Ризик заморозку · Tmin ${waterDay.temperatureMin.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}°C`
    : waterDay.temperatureMax > 33
      ? `Тепловий стрес · Tmax ${waterDay.temperatureMax.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}°C`
      : `Сприятливо · Tmin ≥4°C і Tmax ≤33°C`;

  const points = water.timeline.filter(day => day.date >= sowingDate && day.date <= reviewDate);
  renderWaterChart(points, sowingDate, reviewDate);
  renderDynamics(weather, sowingDate, reviewDate);
  renderAiPlan(weather, sowingDate, aiReviewDate);
  setStatus(`Історичний архів Open-Meteo за сезон ${reviewDate.slice(0, 4)} · фаза розрахована за GDD і технологічною картою.`);
}

function showWeatherUnavailable(message) {
  latestWeatherData = null;
  $('ai-plan-content').innerHTML = '<div class="ai-plan-empty">План поки недоступний. Перевірте координати й дату моніторингу.</div>';
  $('field-water-reserve').className = 'water-reserve unavailable';
  $('field-recommended-sowing').value = 'Немає погодних даних';
  $('field-water-storage').textContent = '—';
  $('field-water-category').textContent = 'Дані тимчасово недоступні';
  $('field-water-balance').textContent = '—';
  $('field-water-balance-note').textContent = 'Потрібні погодні дані';
  $('field-temperature-stress').textContent = 'Дані тимчасово недоступні';
  $('field-water-chart').replaceChildren();
  const body = $('field-dynamics-rows');
  body.replaceChildren();
  const row = document.createElement('tr');
  const cell = document.createElement('td');
  cell.colSpan = 4;
  cell.textContent = 'Динаміка з’явиться, коли погодні дані будуть доступні.';
  row.append(cell);
  body.append(row);
  setStatus(message, true);
}

async function draw() {
  const currentRequest = ++requestNumber;
  const sowingDate = $('field-sowing').value;
  const reviewDate = $('field-monitoring').value;
  if (!sowingDate || !reviewDate) return;
  $('field-dynamics-rows').replaceChildren();
  setStatus('Завантажую щоденну погоду й обчислюю динаміку…');
  try {
    const result = await loadWeather(reviewDate.slice(0, 4), coordinates.latitude, coordinates.longitude);
    if (currentRequest !== requestNumber) return;
    renderResults(result.days, result.seasonStart, result.availableThrough);
  } catch (error) {
    if (currentRequest !== requestNumber) return;
    showWeatherUnavailable(error.message || 'Не вдалося завантажити погодні дані.');
  }
}

async function init() {
  try {
    const response = await fetch('./data.json');
    if (!response.ok) throw Error('Не вдалося завантажити технологічну карту.');
    stageData = await response.json();
    $('field-coordinates').value = `${coordinates.latitude}, ${coordinates.longitude}`;
    $('field-coordinate-form').addEventListener('submit', event => {
      event.preventDefault();
      const next = parseCoordinates($('field-coordinates').value);
      if (!next) {
        setStatus('Введіть широту й довготу двома числами. Приклад: 48.178259, 33.121462.', true);
        return;
      }
      coordinates = next;
      try { localStorage.setItem(locationKey, JSON.stringify(coordinates)); } catch {}
      loadSoil();
      draw();
    });
    $('field-technology').addEventListener('change', technologyCopy);
    $('field-sowing').addEventListener('change', draw);
    $('field-monitoring').addEventListener('change', () => {
      aiDateFollowsField = true;
      aiReviewDate = $('field-monitoring').value;
      draw();
    });
    document.querySelectorAll('[data-plan-period]').forEach(button => button.addEventListener('click', () => {
      planPeriod = button.dataset.planPeriod;
      document.querySelectorAll('[data-plan-period]').forEach(item => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      renderAiPlan(latestWeatherData, $('field-sowing').value, aiReviewDate || $('field-monitoring').value);
    }));
    technologyCopy();
    loadSoil();
    draw();
  } catch (error) {
    setStatus(error.message || 'Не вдалося запустити розрахунок.', true);
  }
}

init();
