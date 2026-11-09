import {calculate,estimateCornSoilWater,parseCoordinates} from './model.js';

const el=id=>document.getElementById(id);
const translations={
  uk:{loading:'Завантаження погоди…',chooseDates:'Оберіть дату моніторингу не раніше дати сівби.',forecastLimit:'Прогноз доступний до {date}. Оберіть ранішу дату моніторингу.',loadingWeather:'Завантажуємо щоденні погодні дані для координат поля…',missingWeather:'За цей період бракує погодних даних, тому фазу не розраховано.',weatherError:'Не вдалося завантажити погоду: {error}. Перевірте з’єднання та спробуйте змінити дату.',pending:'Протокол ще не додано',cropPending:'Модель розвитку та рекомендації для культури «{crop}» буде додано після перевірки джерел.',cornModel:'Модель кукурудзи · пороги GDD і BBCH з пілотної технологічної карти.',noAction:'Для цієї фази окрему дію не зазначено. Продовжуйте польові спостереження.',noCalculation:'Розрахунок дії не виконано.',nextFinal:'Остання фаза технологічної карти',remaining:'До порога {threshold} GDD залишилося {amount} °C·днів.',placeSetup:'Пошук назви місця в Google ще не налаштовано. Погода використовує ваші координати.',placeFound:'{place}. Погода використовує ваші координати.',googleDenied:'Google відхилив запит. Перевірте доступ до API, оплату та обмеження ключа. Погода використовує ваші координати.',googleLimit:'Досягнуто ліміт запитів Google. Погода використовує ваші координати.',googleTimeout:'Google не відповідає. Перевірте, чи дозволений поточний домен сайту для ключа та чи активні Maps JavaScript API і Geocoding API. Погода використовує ваші координати.',placeUnavailable:'Назву місця не вдалося отримати. Погода використовує ваші координати.',invalidCoordinates:'Введіть широту й довготу двома числами. Приклад: 48.178259, 33.121462.',coordinatesUpdated:'Координати оновлено. Шукаємо назву місця…',fieldUpdated:'Місце поля оновлено.',finalStage:'Остання фаза технологічної карти',validDates:'Оберіть коректні дати',soilLoading:'Завантажуємо оцінки ґрунту OpenLandMap для координат поля…',soilUnavailable:'OpenLandMap тимчасово не повертає дані. Спробуйте пізніше.',soilRateLimit:'Досягнуто ліміт запитів сервісу ґрунтових карт. Спробуйте ще раз пізніше.',soilNoData:'Для цих координат немає оцінок ґрунту OpenLandMap.',soilFailed:'Не вдалося завантажити дані OpenLandMap. Перевірте з’єднання та спробуйте ще раз.',soilLoaded:'Оцінки OpenLandMap для вибраного поля завантажено.',waterUnavailable:'Для оцінки потрібні ПВ/ТВ з профілю ґрунту та ET₀ за кожен день періоду.',waterCornOnly:'Оцінку водного балансу поки налаштовано лише для кукурудзи.',waterAt:'На {date}: модельна вологість {moisture}% об’єму ґрунту; доступно {fraction}% між ТВ і ПВ ({available} із {capacity} мм у шарі 0–30 см).',waterLow:'Запас води нижче 30% доступного діапазону — можливий водний стрес; перевірте поле.',waterModerate:'Запас води становить 30–70% доступного діапазону.',waterHigh:'Запас води вище 70% доступного діапазону.',waterLoading:'Розраховуємо водний баланс…'},
  en:{loading:'Loading weather…',chooseDates:'Choose a monitoring date on or after the sowing date.',forecastLimit:'Forecasts are available up to {date}. Choose an earlier monitoring date.',loadingWeather:'Loading daily weather for the field coordinates…',missingWeather:'Weather data is missing for part of this date range, so the stage was not calculated.',weatherError:'Weather could not be loaded: {error}. Check your connection and try changing a date.',pending:'Protocol pending',cropPending:'The {crop} growth model and recommendations will be added after its source data is reviewed.',cornModel:'Corn model · GDD and BBCH thresholds from the pilot technological card.',noAction:'No specific action is listed for this stage. Continue field observations.',noCalculation:'No action calculated.',nextFinal:'Final stage in the technological card',remaining:'{amount} °C·days remaining to the {threshold} GDD threshold.',placeSetup:'Google place-name lookup is not configured yet. Weather uses your coordinates.',placeFound:'{place}. Weather uses your coordinates.',googleDenied:'Google rejected the request. Check API access, billing, and key restrictions. Weather uses your coordinates.',googleLimit:'Google lookup limit reached. Weather uses your coordinates.',googleTimeout:'Google did not respond. Check that this site domain is allowed for the key and that Maps JavaScript API and Geocoding API are enabled. Weather uses your coordinates.',placeUnavailable:'Place name unavailable. Weather uses your coordinates.',invalidCoordinates:'Enter latitude, longitude as two numbers. Example: 48.178259, 33.121462.',coordinatesUpdated:'Coordinates updated. Looking up the place name…',fieldUpdated:'Field location updated.',finalStage:'Final stage in the technological card',validDates:'Choose valid dates',soilLoading:'Loading OpenLandMap estimates for this field…',soilUnavailable:'OpenLandMap is temporarily not returning data. Please try again later.',soilRateLimit:'The soil-map service limit was reached. Please try again later.',soilNoData:'OpenLandMap has no soil estimates for these coordinates.',soilFailed:'Could not load OpenLandMap data. Check your connection and try again.',soilLoaded:'OpenLandMap estimates for this field have loaded.',waterUnavailable:'The estimate needs field-capacity/wilting-point soil data and daily ET₀ for the whole period.',waterCornOnly:'The water-balance estimate is currently configured for corn only.',waterAt:'On {date}: modeled soil moisture {moisture}% by volume; {fraction}% of the available range between wilting point and field capacity ({available} of {capacity} mm in the 0–30 cm layer).',waterLow:'Water storage is below 30% of the available range; water stress is possible. Check field conditions.',waterModerate:'Water storage is 30–70% of the available range.',waterHigh:'Water storage is above 70% of the available range.',waterLoading:'Calculating the water balance…'}
};
let language='uk';
function message(key,values={}){return (translations[language][key]||translations.uk[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');}
const stageNamesEn={0:'Dry seed in the soil',1:'Start of seed imbibition (water uptake)',3:'Seed fully imbibed',5:'Radicle emerges from the seed',7:'Coleoptile emerges from the seed',9:'Emergence: coleoptile breaks through the soil (crook stage)',10:'First leaf emerges from the coleoptile',11:'First leaf fully unfolded',12:'Two leaves fully unfolded',13:'Three leaves unfolded (end of seed-based nutrition)',14:'Four leaves fully unfolded',15:'Five leaves unfolded (transition to root nutrition)',16:'Six leaves fully unfolded',17:'Seven leaves fully unfolded',18:'Eight leaves unfolded (ear components forming)',19:'Nine or more leaves unfolded',30:'Beginning of stem elongation (nodes extending)',31:'First stem node clearly visible above the soil',32:'Second node above the soil surface',34:'Fourth node above the soil surface',39:'Flag leaf unfolded; tassel tip visible',51:'Tassel tip emerging from the leaf sheath',53:'Beginning of tassel branching',59:'Tassel fully emerged and spread out',61:'Beginning of tassel pollen shed; silks emerging on the ear',63:'Full flowering: middle of tassel shedding pollen',65:'Full flowering: tassel in flower, silks fully receptive',67:'Flowering ends; silks begin to dry',69:'End of flowering; silks completely dry and brown',71:'Watery ripe: kernels blistered, liquid clear',73:'Early milk: kernel contents liquid and white',75:'Mid milk: kernel contents have a cream-like consistency',79:'Kernels have reached final size',83:'Early dough stage',85:'Soft dough stage (kernel dent appears)',87:'Physiological maturity (black layer)',89:'Full biological maturity: ear husks dry',92:'Leaves and stem fully yellowed (dry matter accumulation complete)',97:'Plant fully dried (standing dead above-ground parts)'};
const uiText={uk:{brand:'Прогноз урожайності <span> / ПЛАНУВАННЯ КУЛЬТУР</span>',headerNote:'Технологічна карта · перший прототип',season:'Планування сільськогосподарського сезону',headline:'Відстежуйте фазу розвитку. Плануйте наступні операції.',intro:'Відстежуйте розвиток культури за накопиченими градусо-днями (GDD). Рекомендації визначаються за орієнтовною фазою BBCH і технологічним протоколом обраної культури.',field:'Ваше поле',go:'Перейти',fieldHint:'Введіть широту й довготу з Google Maps. Приклад: 48.178259, 33.121462.',crop:'Ваша культура',sowing:'Дата сівби',monitoring:'Дата моніторингу',soilTitle:'Профіль ґрунту',soilIntro:'Оцінки OpenLandMap: властивості верхнього шару 0–30 см і вологість ґрунту на глибині 10 см.',soilRefresh:'Оновити дані',soilWaiting:'Завантажуємо дані для координат поля…',soilDepth:'Шар',soilSand:'Пісок',soilSilt:'Мул',soilClay:'Глина',soilSoc:'Органічний вуглець (SOC)',soilFc:'ПВ · 10 см',soilPwp:'ТВ · 10 см',soilAccuracy:'Глобальні модельні оцінки, не аналіз проби з поля. Пісок, мул, глина, SOC і pH: роздільність близько 30 м, шар 0–30 см (модель 2020–2022). ПВ/ТВ: близько 250 м, глибина 10 см (модель 1950–2017). SOC — органічний вуглець, а не пряме вимірювання гумусу. ПВ — потенційна вологоємність; ТВ — точка в’янення.',soilSource:'OpenLandMap SoilDB',soilWaterSource:'Дані про вологість ґрунту',waterTitle:'Орієнтовна вологість ґрунту',waterIntro:'Спрощений водний баланс верхнього шару ґрунту від дати сівби до дати моніторингу.',waterStart:'Запас доступної води на дату сівби (припущення)',waterMethod:'Модель: початковий запас + опади − ET₀ × Kc кукурудзи, обмежено між ТВ і ПВ. Припускає відсутність поливу й стоку; надлишок понад ПВ вважається дренажем. Значення ПВ/ТВ на глибині 10 см використані як наближення для шару 0–30 см.',waterSource:'Коефіцієнти кукурудзи FAO',gddLabel:'Накопичено GDD',gddUnit:'°C·днів · базова температура 10°C',stageLabel:'Орієнтовна фаза',daysLabel:'Днів від сівби',daysNote:'Включно з днем сівби',currentStage:'ПОТОЧНА ФАЗА',actionTitle:'Рекомендована дія',actionNote:'Формулювання з технологічної карти. Рекомендації щодо обробок потребують перевірки агрономом перед використанням.',nextStage:'Наступна фаза',weatherNote:'Погода оцінюється за регіональними моделями, а не вимірюється безпосередньо на полі. Прогноз доступний на період до 16 днів.',timeline:'Динаміка розвитку',timelineNote:'Кожен рядок показує перший день досягнення нової фази BBCH.',date:'ДАТА',stage:'ФАЗА',howTitle:'Як працює розрахунок',howText:'Щоденний GDD = max(0, середня добова температура − 10°C). Накопичення починається з обраної дати сівби включно. BBCH визначається за найбільшим досягнутим порогом GDD з технологічної карти; фазу можна уточнювати за польовими спостереженнями.',weatherSource:'Дані про погоду надходять від Open-Meteo. BBCH є оцінкою і ще не перевірений за польовими спостереженнями.',footerWeather:'Погодні дані:',privacy:'Конфіденційність',terms:'Умови використання',footerNote:'прототип розвитку культур · числовий прогноз урожайності ще не реалізовано'},en:{brand:'Yield Forecast <span> / CROP PLANNER</span>',headerNote:'Technological card · first prototype',season:'Farming Season Planning',headline:'Know the stage. Plan the next action.',intro:'Track crop development from accumulated growing degree days (GDD). Recommendations are based on the estimated BBCH stage and the selected crop’s technological protocol.',field:'Your Field',go:'Go',fieldHint:'Enter latitude, longitude from Google Maps. Example: 48.178259, 33.121462.',crop:'Your Crop',sowing:'Your Sowing Date',monitoring:'Your Monitoring Date',soilTitle:'Soil profile',soilIntro:'OpenLandMap estimates for 0–30 cm topsoil properties and soil water content at 10 cm depth.',soilRefresh:'Refresh data',soilWaiting:'Loading soil data for the field coordinates…',soilDepth:'Layer',soilSand:'Sand',soilSilt:'Silt',soilClay:'Clay',soilSoc:'Soil organic carbon (SOC)',soilFc:'Field capacity, 10 cm',soilPwp:'Wilting point, 10 cm',soilAccuracy:'Global model estimates, not field soil-test results. Sand, silt, clay, SOC and pH: about 30 m resolution, 0–30 cm layer (2020–2022 model). Field capacity and wilting point: about 250 m, 10 cm depth (1950–2017 model). SOC is organic carbon, not a direct humus measurement.',soilSource:'OpenLandMap SoilDB',soilWaterSource:'OpenLandMap soil-water data',waterTitle:'Estimated soil moisture',waterIntro:'A simplified water balance for the topsoil from sowing date through monitoring date.',waterStart:'Available water at sowing (assumption)',waterMethod:'Model: initial storage + rainfall − ET₀ × corn Kc, bounded by wilting point and field capacity. Assumes no irrigation or runoff; water above field capacity drains. The 10 cm field-capacity/wilting-point values are used as a proxy for the 0–30 cm layer.',waterSource:'FAO corn crop coefficients',gddLabel:'Accumulated GDD',gddUnit:'°C·days · base temperature 10°C',stageLabel:'Estimated stage',daysLabel:'Days from sowing',daysNote:'Including the sowing day',currentStage:'CURRENT STAGE',actionTitle:'Recommended action',actionNote:'Wording from the technological card. Treatment recommendations require agronomic review before use.',nextStage:'Next stage',weatherNote:'Weather is estimated from regional models, not measured at the field. Forecasts are available up to 16 days ahead.',timeline:'Development timeline',timelineNote:'Each row marks the first day a new BBCH stage was reached.',date:'DATE',stage:'STAGE',howTitle:'How the calculation works',howText:'Daily GDD = max(0, daily average temperature − 10°C). Accumulation starts on the selected sowing date, including that day. BBCH is selected using the highest reached GDD threshold in the technological card; field observations can refine the estimate.',weatherSource:'Weather data comes from Open-Meteo. BBCH is an estimate and has not been checked against field observations.',footerWeather:'Weather data by',privacy:'Privacy',terms:'Terms of Use',footerNote:'Crop development prototype · no numerical yield forecast yet'}};
function setLanguage(next){language=next;document.documentElement.lang=next;document.title=next==='uk'?'Прогноз урожайності · планування культур':'Yield Forecast · Crop planner';document.querySelectorAll('[data-i18n]').forEach(node=>{const key=node.dataset.i18n;node.innerHTML=uiText[next][key]||uiText.uk[key];});const crops=next==='uk'?['Кукурудза','Пшениця','Соя','Соняшник','Цукровий буряк','Ріпак']:['Corn','Wheat','Soybeans','Sunflower','Sugar beet','Rapeseed'];[...el('crop').options].forEach((option,index)=>option.textContent=crops[index]);const uk=el('language-uk'),en=el('language-en');if(uk&&en){uk.setAttribute('aria-pressed',String(next==='uk'));en.setAttribute('aria-pressed',String(next==='en'));}try{localStorage.setItem('yield-forecast-language',next);}catch{}renderSoilState();draw();}
const data=await fetch('./data.json').then(r=>{
  if(!r.ok)throw Error('Unable to load the technological card');
  return r.json();
});
const defaultLocation={
  latitude:50.258679,
  longitude:34.043516,
  label:'Lyuten’ka, Poltava Oblast, Ukraine'
};
const locationStorageKey='yield-forecast-field-location';
let activePlaceLookup=0;
function readSavedLocation(){
  try{
    const saved=JSON.parse(localStorage.getItem(locationStorageKey));
    if(Number.isFinite(saved?.latitude)&&Number.isFinite(saved?.longitude)
      &&Math.abs(saved.latitude)<=90&&Math.abs(saved.longitude)<=180){
      const isPilot=saved.latitude===defaultLocation.latitude&&saved.longitude===defaultLocation.longitude;
      return {
        latitude:saved.latitude,
        longitude:saved.longitude,
        label:isPilot?defaultLocation.label:`Field location (${saved.latitude.toFixed(6)}, ${saved.longitude.toFixed(6)})`
      };
    }
  }catch{}
  return {...defaultLocation};
}
let fieldLocation=readSavedLocation();
const timezone='Europe/Kyiv';
const dayMs=86400000;
const weatherCache=new Map();
let googleGeocoderPromise;
const soilStorageKey='yield-forecast-soil-cache-v2-openlandmap';
let soilData=null;
let soilStatusKey='soilLoading';
let soilRequestId=0;
let latestWeather=null;
let latestReviewDate='';

const fmt=date=>new Date(date+'T00:00:00Z').toLocaleDateString(language==='uk'?'uk-UA':'en-GB',{
  day:'numeric',month:language==='uk'?'long':'short',year:'numeric',timeZone:'UTC'
});
const utcDay=date=>Date.parse(date+'T00:00:00Z');
const stageName=stage=>language==='en'?(stageNamesEn[stage.bbch]||stage.name):stage.name;
const addDays=(date,count)=>new Date(utcDay(date)+count*dayMs).toISOString().slice(0,10);
const daysBetween=(start,end)=>Math.round((utcDay(end)-utcDay(start))/dayMs);
function todayInKyiv(){
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'
  }).formatToParts(new Date());
  const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function requestWeather(endpoint,params){
  const url=new URL(endpoint);
  for(const [key,value] of Object.entries({
    latitude:fieldLocation.latitude,
    longitude:fieldLocation.longitude,
    ...params,
    daily:'temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration',
    temperature_unit:'celsius',timezone
  }))url.searchParams.set(key,value);
  const key=url.toString();
  if(!weatherCache.has(key))weatherCache.set(key,(async()=>{
    const response=await fetch(key);
    const body=await response.json();
    if(!response.ok||body.error)throw Error(body.reason||'Weather service is unavailable');
    const dates=body.daily?.time||[];
    const temperatures=body.daily?.temperature_2m_mean||[];
    const rain=body.daily?.precipitation_sum||[];
    const et0=body.daily?.et0_fao_evapotranspiration||[];
    return dates.map((date,index)=>({
      date,
      temperature:temperatures[index],
      rain:rain[index],
      et0:et0[index]
    })).filter(day=>Number.isFinite(day.temperature));
  })().catch(error=>{
    weatherCache.delete(key);
    throw error;
  }));
  return weatherCache.get(key);
}

async function loadWeather(sowingDate,reviewDate,today){
  const yesterday=addDays(today,-1);
  const latestForecast=addDays(today,15);
  const requests=[];
  if(sowingDate<=yesterday){
    const historyEnd=reviewDate<yesterday?reviewDate:yesterday;
    if(sowingDate<=historyEnd)requests.push(requestWeather(
      'https://archive-api.open-meteo.com/v1/archive',
      {start_date:sowingDate,end_date:historyEnd}
    ));
  }
  if(reviewDate>=today){
    const forecastStart=sowingDate>today?sowingDate:today;
    const forecastEnd=reviewDate<latestForecast?reviewDate:latestForecast;
    if(forecastStart<=forecastEnd)requests.push(requestWeather(
      'https://api.open-meteo.com/v1/forecast',
      {start_date:forecastStart,end_date:forecastEnd}
    ));
  }
  const periods=await Promise.all(requests);
  return periods.flat().filter(day=>day.date>=sowingDate&&day.date<=reviewDate)
    .sort((a,b)=>a.date.localeCompare(b.date));
}

function applyLocation(latitude,longitude,label,status='Field location updated.'){
  fieldLocation={latitude,longitude,label};
  try{localStorage.setItem(locationStorageKey,JSON.stringify({latitude,longitude}));}catch{}
  if(el('active-location'))el('active-location').textContent=label;
  el('location-status').textContent=status;
  loadSoilProfile();
  draw();
}

function setSoilStatus(key){soilStatusKey=key;const node=el('soil-status');if(node){node.textContent=message(key);node.classList.toggle('soil-error',key==='soilUnavailable'||key==='soilRateLimit'||key==='soilFailed'||key==='soilNoData');}}
function renderSoilState(){
  setSoilStatus(soilStatusKey);
  const results=el('soil-results');
  const body=el('soil-table-body');
  if(!results||!body)return;
  results.hidden=!soilData;
  body.replaceChildren();
  if(!soilData)return;
  const depthLabels={'0-30cm':language==='uk'?'0–30 см':'0–30 cm'};
  for(let index=0;index<soilData.depths.length;index++){
    const row=document.createElement('tr');
    const depth=document.createElement('th');depth.scope='row';depth.textContent=depthLabels[soilData.depths[index]]||soilData.depths[index];row.append(depth);
    for(const property of ['sand','silt','clay','soc','phh2o','wv0033','wv1500']){
      const cell=document.createElement('td');cell.className='soil-value';
      const value=soilData.properties[property]?.[index];
      const unit=property==='phh2o'?'':property==='soc'?(language==='uk'?' г/кг':' g/kg'):'%';
      cell.textContent=Number.isFinite(value)?`${value.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1})}${unit}`:'—';
      row.append(cell);
    }
    body.append(row);
  }
  renderWaterBalance();
}

function renderWaterBalance(){
  const output=el('water-output');
  if(!output)return;
  if(el('crop').value!=='corn'){
    output.replaceChildren(Object.assign(document.createElement('p'),{className:'muted',textContent:message('waterCornOnly')}));
    return;
  }
  const fc=soilData?.properties?.wv0033?.[0];
  const pwp=soilData?.properties?.wv1500?.[0];
  const initial=Number(el('water-start').value);
  const estimate=latestWeather?.length?estimateCornSoilWater(latestWeather,fc,pwp,initial):null;
  if(!estimate){
    output.replaceChildren(Object.assign(document.createElement('p'),{className:'muted',textContent:message('waterUnavailable')}));
    return;
  }
  const fraction=Math.round(estimate.availableFraction*100);
  const date=fmt(latestReviewDate);
  const reading=document.createElement('p');reading.className='water-reading';
  reading.textContent=message('waterAt',{date,moisture:estimate.moisturePercent.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1}),fraction,available:estimate.availableMm.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1}),capacity:estimate.capacityMm.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1})});
  const range=document.createElement('div');range.className='water-range';
  const low=document.createElement('span');low.textContent=`ТВ ${pwp}%`;
  const high=document.createElement('span');high.textContent=`ПВ ${fc}%`;
  if(language==='en'){low.textContent=`Wilting point ${pwp}%`;high.textContent=`Field capacity ${fc}%`;}
  range.append(low,high);
  const bar=document.createElement('div');bar.className='water-bar';bar.setAttribute('role','img');bar.setAttribute('aria-label',`${fraction}% ${language==='uk'?'доступного запасу води':'of available water'} between wilting point and field capacity`);
  const marker=document.createElement('div');marker.className='water-marker';marker.style.width=`${fraction}%`;bar.append(marker);
  const interpretation=document.createElement('p');interpretation.className='muted';
  interpretation.textContent=message(fraction<30?'waterLow':fraction>70?'waterHigh':'waterModerate');
  output.replaceChildren(reading,range,bar,interpretation);
}
async function loadSoilProfile(){
  const requestId=++soilRequestId;
  const coordinates=`${fieldLocation.latitude.toFixed(6)},${fieldLocation.longitude.toFixed(6)}`;
  soilData=null;setSoilStatus('soilLoading');renderSoilState();
  try{
    const cached=JSON.parse(localStorage.getItem(soilStorageKey)||'null');
    if(cached?.coordinates===coordinates&&Date.now()-cached.savedAt<86400000&&cached.data){
      if(requestId!==soilRequestId)return;
      soilData=cached.data;soilStatusKey='soilLoaded';renderSoilState();return;
    }
  }catch{}
  try{
    const query=new URLSearchParams({lat:String(fieldLocation.latitude),lon:String(fieldLocation.longitude)});
    const response=await fetch(`/api/soil?${query}`);
    const result=await response.json().catch(()=>({}));
    if(requestId!==soilRequestId)return;
    if(!response.ok){soilStatusKey=result.error==='soil_rate_limited'?'soilRateLimit':result.error==='soil_no_data'?'soilNoData':'soilUnavailable';renderSoilState();return;}
    if(!Array.isArray(result.depths)||!result.properties){soilStatusKey='soilFailed';renderSoilState();return;}
    soilData=result;soilStatusKey='soilLoaded';
    try{localStorage.setItem(soilStorageKey,JSON.stringify({coordinates,savedAt:Date.now(),data:result}));}catch{}
    renderSoilState();
  }catch{
    if(requestId!==soilRequestId)return;
    soilStatusKey='soilFailed';renderSoilState();
  }
}

async function lookUpPlaceName(latitude,longitude,lookupId){
  const apiKey=document.querySelector('meta[name="google-maps-api-key"]')?.content;
  if(!apiKey){
    el('location-status').textContent=message('placeSetup');
    return;
  }
  try{
    const geocoder=await getGoogleGeocoder(apiKey);
    const results=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('GEOCODER_TIMEOUT')),12000);
      geocoder.geocode({location:{lat:latitude,lng:longitude},language:'en'},(places,status)=>{
        clearTimeout(timer);
        if(status!=='OK'||!places?.length){reject(Error(status));return;}
        resolve(places);
      });
    });
    if(lookupId!==activePlaceLookup||fieldLocation.latitude!==latitude||fieldLocation.longitude!==longitude)return;
    const label=getGoogleAdministrativeLabel(results);
    if(!label)throw Error('No place name was returned.');
    fieldLocation={...fieldLocation,label};
    if(el('active-location'))el('active-location').textContent=label;
    el('location-status').textContent=message('placeFound',{place:label});
  }catch(error){
    if(lookupId!==activePlaceLookup)return;
    el('location-status').textContent=error.message==='REQUEST_DENIED'
      ?message('googleDenied')
      :error.message==='OVER_QUERY_LIMIT'?message('googleLimit')
      :error.message==='MAPS_LOAD_TIMEOUT'||error.message==='GEOCODER_TIMEOUT'?message('googleTimeout'):message('placeUnavailable');
  }
}

function getGoogleGeocoder(apiKey){
  const createGeocoder=async()=>{
    const maps=window.google?.maps;
    if(!maps)throw Error('Google Maps did not initialize.');
    if(typeof maps.importLibrary==='function'){
      const {Geocoder}=await maps.importLibrary('geocoding');
      return new Geocoder();
    }
    if(maps.Geocoder)return new maps.Geocoder();
    throw Error('Google Geocoding library is unavailable.');
  };
  if(window.google?.maps?.importLibrary||window.google?.maps?.Geocoder)return Promise.resolve().then(createGeocoder);
  if(googleGeocoderPromise)return googleGeocoderPromise;
  googleGeocoderPromise=new Promise((resolve,reject)=>{
    const callbackName='__yieldForecastGoogleMapsReady';
    const script=document.createElement('script');
    let settled=false;
    let timer;
    const previousAuthFailure=window.gm_authFailure;
    const cleanup=()=>{
      clearTimeout(timer);
      delete window[callbackName];
      if(window.gm_authFailure===authFailure){
        if(previousAuthFailure)window.gm_authFailure=previousAuthFailure;
        else delete window.gm_authFailure;
      }
    };
    const finish=(error)=>{
      if(settled)return;
      settled=true;cleanup();
      if(error){reject(error);return;}
      createGeocoder().then(resolve,reject);
    };
    const authFailure=()=>{
      try{previousAuthFailure?.();}catch{}
      finish(Error('REQUEST_DENIED'));
    };
    const url=new URL('https://maps.googleapis.com/maps/api/js');
    url.searchParams.set('key',apiKey);
    url.searchParams.set('loading','async');
    url.searchParams.set('callback',callbackName);
    url.searchParams.set('libraries','geocoding');
    script.src=url.toString();
    script.async=true;
    window.gm_authFailure=authFailure;
    window[callbackName]=()=>finish();
    script.onerror=()=>finish(Error('Google Maps did not load.'));
    timer=setTimeout(()=>finish(Error('MAPS_LOAD_TIMEOUT')),12000);
    document.head.append(script);
  }).catch(error=>{googleGeocoderPromise=null;throw error;});
  return googleGeocoderPromise;
}

function getGoogleAdministrativeLabel(results){
  const components=results.flatMap(result=>result.address_components||[]);
  const get=type=>components.find(component=>component.types.includes(type))?.long_name;
  const parts=[
    get('administrative_area_level_2')||get('administrative_area_level_3'),
    get('administrative_area_level_1'),
    get('country')
  ].filter(Boolean);
  return [...new Set(parts)].join(', ')||results[0]?.formatted_address||'';
}

function clearResults(message=''){
  el('gdd').textContent='—';
  el('bbch').textContent='—';
  el('phase').textContent=message||'Select valid dates';
  el('days').textContent='—';
  el('action').textContent='No action calculated.';
  el('next').textContent='—';
  el('remaining').textContent='';
  el('progress').value=0;
  el('timeline').replaceChildren();
}

function drawResult(weather,sowingDate,reviewDate){
  const expected=daysBetween(sowingDate,reviewDate)+1;
  const complete=weather.length===expected&&weather.every((day,index)=>
    day.date===addDays(sowingDate,index)
  );
  if(!complete){
    latestWeather=null;latestReviewDate=reviewDate;renderWaterBalance();
    clearResults();
    el('error').textContent=message('missingWeather');
    return;
  }
  latestWeather=weather;latestReviewDate=reviewDate;
  renderWaterBalance();
  el('error').textContent='';
  const result=calculate(weather,data.stages,sowingDate,reviewDate);
  const stage=result.stage;
  el('gdd').textContent=stage?result.gdd.toFixed(1):'—';
  el('bbch').textContent=stage?'BBCH '+String(stage.bbch).padStart(2,'0'):'—';
  el('phase').textContent=stage?stageName(stage):(language==='uk'?'Оберіть коректні дати':'Select valid dates');
  el('days').textContent=stage?result.timeline.length:'—';
    el('action').textContent=stage?(stage.action&&stage.action!=='—'?stage.action:message('noAction')):message('noCalculation');
  const next=stage&&data.stages.find(item=>item.threshold>stage.threshold);
  el('next').textContent=next?`BBCH ${String(next.bbch).padStart(2,'0')} · ${stageName(next)}`:stage?message('nextFinal'):'—';
  el('remaining').textContent=next?message('remaining',{amount:(next.threshold-result.gdd).toFixed(1),threshold:next.threshold}):'';
  el('progress').value=next?Math.min(100,100*(result.gdd-stage.threshold)/(next.threshold-stage.threshold)):stage?100:0;
  el('timeline').replaceChildren();
  let last=-1;
  for(const day of result.timeline){
    if(day.stage.bbch===last)continue;
    last=day.stage.bbch;
    const row=document.createElement('tr');
    for(const text of [fmt(day.date),String(day.stage.bbch).padStart(2,'0'),day.gdd.toFixed(1),stageName(day.stage)]){
      const cell=document.createElement('td');
      cell.textContent=text;
      row.append(cell);
    }
    el('timeline').append(row);
  }
}

let activeRequest=0;
async function draw(){
  const requestId=++activeRequest;
  latestWeather=null;
  renderWaterBalance();
  const crop=el('crop').value;
  if(crop!=='corn'){
    clearResults(message('pending'));
    el('error').textContent='';
    el('crop-status').textContent=message('cropPending',{crop:el('crop').selectedOptions[0].text});
    return;
  }
  el('crop-status').textContent='';
  const sowingDate=el('sowing').value;
  const reviewDate=el('review').value;
  const today=todayInKyiv();
  el('error').textContent='';
  if(!sowingDate||!reviewDate||sowingDate>reviewDate){
    clearResults();
    el('error').textContent=message('chooseDates');
    return;
  }
  if(reviewDate>addDays(today,15)){
    clearResults();
    el('error').textContent=message('forecastLimit',{date:fmt(addDays(today,15))});
    return;
  }
  clearResults('Loading weather…');
  el('error').textContent=message('loadingWeather');
  try{
    const weather=await loadWeather(sowingDate,reviewDate,today);
    if(requestId!==activeRequest)return;
    drawResult(weather,sowingDate,reviewDate);
  }catch(error){
    if(requestId!==activeRequest)return;
    clearResults();
    el('error').textContent=message('weatherError',{error:error.message});
  }
}

el('location-form').addEventListener('submit',event=>{
  event.preventDefault();
  const coordinates=parseCoordinates(el('location-query').value);
  if(!coordinates){
    el('location-status').textContent=message('invalidCoordinates');
    return;
  }
  const label=`Field location (${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)})`;
  const lookupId=++activePlaceLookup;
  applyLocation(coordinates.latitude,coordinates.longitude,label,message('coordinatesUpdated'));
  lookUpPlaceName(coordinates.latitude,coordinates.longitude,lookupId);
});
el('location-query').value=`${fieldLocation.latitude}, ${fieldLocation.longitude}`;
if(el('active-location'))el('active-location').textContent=fieldLocation.label;
el('soil-refresh').addEventListener('click',loadSoilProfile);
el('water-start').addEventListener('change',renderWaterBalance);
el('language-uk').addEventListener('click',()=>setLanguage('uk'));
el('language-en').addEventListener('click',()=>setLanguage('en'));
try{const savedLanguage=localStorage.getItem('yield-forecast-language');if(savedLanguage==='en')setLanguage('en');else setLanguage('uk');}catch{setLanguage('uk');}
el('crop').addEventListener('change',draw);
for(const id of ['sowing','review'])el(id).addEventListener('change',draw);
draw();
loadSoilProfile();
