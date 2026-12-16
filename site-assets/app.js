import {calculate,estimateCornSoilWater,estimateSowingWaterReserve,recommendCornSowingDate,findHerbicideWindows,findPestScoutingAlerts,findDiseaseRiskAlerts,parseCoordinates} from './model.js';

const el=id=>document.getElementById(id);
const herbicideCopy={
  uk:{pill:'ГЕРБІЦИДНИЙ ЗАХИСТ',title:'Динамічна технологічна картка',intro:'Спільне вікно для кукурудзи та восьми видів бур’янів за фазами розвитку, погодою й модельним водним балансом.',waiting:'Очікуємо дані поля та погоди…',windowsTitle:'Дати спільного вікна',actionsTitle:'Дії за вибраною датою',weed:'Бур’ян',product:'Препарат / ДР',registration:'Статус у техкарті',dose:'Норма з техкарти',efficacy:'Ефективність',conditionsTitle:'Умови розрахунку',weedCondition:'Усі 8 видів бур’янів одночасно в BBCH 12–14; GDD кожного виду накопичується від 1 березня за його базовою температурою.',cornCondition:'Кукурудза — не вище BBCH 18.',weatherCondition:'Середній вітер ≤5 м/с; опади <2 мм/добу; середня температура 10–25°C, мінімальна ≥7°C, максимальна ≤30°C.',waterCondition:'Дні з можливим водним стресом виключаються.',doseNote:'Препарати підібрані з вкладки «Гербіциди» за вибраною технологією та фазою культури. Перед внесенням звірте цільову фазу бур’яну й чинну етикетку. Ефективність і дози наведені за техкартою.',pending:'Для цієї культури динамічну картку гербіцидного захисту ще не налаштовано.',needData:'Не вдалося сформувати вікно: потрібні погодні дані, оцінка ПВ/ТВ ґрунту та початкова вологість на 1 березня.',currentEligible:'Можливо провести обробку {date}. На вибрану дату виконані всі погоджені умови.',currentBlocked:'На вибрану дату спільне вікно не відкрите. {summary}',windowsExist:'У вибраному періоді є спільні дати: {dates}.',noWindows:'У решті сезону за історичним архівом погоди спільного вікна для всіх восьми бур’янів не знайдено.',range:'{start} – {end}',single:'{date}',inside:'У цільовій фазі',outside:'Поза BBCH 12–14',inSelectedWindow:'Умови виконані',outSelectedWindow:'Умови не виконані',cornStage:'Кукурудза BBCH {bbch}',wind:'середній вітер >5 м/с або немає даних',rain:'опади ≥2 мм/добу або немає даних',meanTemperature:'середня температура поза 10–25°C',minimumTemperature:'мінімальна температура нижче 7°C',maximumTemperature:'максимальна температура вище 30°C',waterStress:'можливий водний стрес або немає оцінки',weedStage:'не всі бур’яни одночасно в BBCH 12–14'},
  en:{pill:'HERBICIDE PLAN',title:'Dynamic technological card',intro:'A shared treatment window for corn and eight weed species, based on growth stages, weather, and the modeled soil-water balance.',waiting:'Waiting for field and weather data…',windowsTitle:'Shared treatment dates',actionsTitle:'Actions for the selected date',weed:'Weed',product:'Product / active ingredient',registration:'Crop-card status',dose:'Rate from the card',efficacy:'Efficacy',conditionsTitle:'Calculation conditions',weedCondition:'All 8 weed species are simultaneously at BBCH 12–14; each species’ GDD accumulates from March 1 using its own base temperature.',cornCondition:'Corn is no later than BBCH 18.',weatherCondition:'Mean wind ≤5 m/s; precipitation <2 mm/day; mean temperature 10–25°C, minimum ≥7°C, maximum ≤30°C.',waterCondition:'Days with possible water stress are excluded.',doseNote:'Products come from the “Herbicides” sheet and are filtered by the selected technology and crop stage. Confirm the weed target stage and current product label before application. Efficacy and rates are shown as provided in the card.',pending:'The dynamic herbicide card is not configured for this crop yet.',needData:'Cannot calculate a treatment window: weather, soil field-capacity/wilting-point estimates, and March 1 initial moisture are required.',currentEligible:'Treatment may be possible on {date}. All agreed conditions are met for the selected date.',currentBlocked:'The shared window is not open on the selected date. {summary}',windowsExist:'Shared dates in the selected period: {dates}.',noWindows:'No shared treatment window was found in the rest of the season in the historical weather archive.',range:'{start} – {end}',single:'{date}',inside:'Within target stage',outside:'Outside BBCH 12–14',inSelectedWindow:'Conditions met',outSelectedWindow:'Conditions not met',cornStage:'Corn BBCH {bbch}',wind:'mean wind >5 m/s or unavailable',rain:'precipitation ≥2 mm/day or unavailable',meanTemperature:'mean temperature outside 10–25°C',minimumTemperature:'minimum temperature below 7°C',maximumTemperature:'maximum temperature above 30°C',waterStress:'possible water stress or estimate unavailable',weedStage:'not all weeds are simultaneously at BBCH 12–14'}
};
function herbicideMessage(key,values={}){return (herbicideCopy[language][key]||herbicideCopy.uk[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');}
function applyHerbicideLanguage(){document.querySelectorAll('[data-herbicide-i18n]').forEach(node=>{const key=node.dataset.herbicideI18n;node.textContent=herbicideMessage(key);});}
const weedProductCodes={ambrosia:'ambrosia_artemisiifolia',convolvulus:'convolvulus_arvensis',fallopia:'fallopia_convolvulus',chenopodium:'chenopodium_album',setaria:'setaria_glauca'};
const weedProductGroups={cirsium:'perennial_dicot',echinochloa:'grass_complex',amaranthus:'annual_dicot'};
function productsForWeed(weed,cornBbch){
  const technology=el('technology')?.value||'intensive';
  const common=herbicideProducts.products.filter(product=>product.method==='FOLIAR'
    &&product.technology===technology&&product.active==='Так'
    &&Number.isFinite(product.cropBbchMin)&&Number.isFinite(product.cropBbchMax)
    &&cornBbch>=product.cropBbchMin&&cornBbch<=product.cropBbchMax);
  const exactCode=weedProductCodes[weed.id];
  const exact=common.filter(product=>product.level==='SPECIFIC'&&product.weedCode===exactCode);
  if(exact.length)return exact;
  const groupCode=weedProductGroups[weed.id];
  return groupCode?common.filter(product=>product.level==='GROUP'&&product.weedCode===groupCode):[];
}
function productRate(product){
  const low=String(product.rateMin??'').replace('.',',');
  const high=String(product.rateMax??'').replace('.',',');
  const range=low&&high&&low!==high?`${low}–${high}`:(low||high||'—');
  return `${range}${product.rateUnit?` ${product.rateUnit}`:''}`;
}
function productStatus(product){
  if(language==='en'){
    if(product.registrationStatus?.startsWith('Зареєстровано'))return `Registered · ${product.registrationStatus.replace('Зареєстровано','').replace(/[()]/g,'').trim()}`;
    if(product.registrationStatus?.startsWith('Не зареєстровано'))return 'Not registered';
    if(product.registrationStatus?.startsWith('Немає реєстрації'))return 'Not registered for corn';
    if(product.registrationStatus?.startsWith('Не уточнено'))return 'Registration not specified';
  }
  return product.registrationStatus||'—';
}
const translations={
  uk:{loading:'Завантаження погоди…',chooseDates:'Оберіть дату моніторингу не раніше дати сівби.',forecastLimit:'Архів історичної погоди доступний до {date}. Оберіть дату моніторингу в межах доступної історії сезону.',loadingWeather:'Завантажуємо щоденні погодні дані для координат поля…',missingWeather:'За цей період бракує погодних даних, тому фазу не розраховано.',weatherError:'Не вдалося завантажити погоду: {error}. Перевірте з’єднання та спробуйте змінити дату.',sowingRecommendationNote:'Для кукурудзи: середньодобова температура повітря мінус 1°C має дати щонайменше 11°C у ґрунті; нічний мінімум ≥0°C три дні поспіль. Запас води ≥40 мм за моделлю таблиці (стартове припущення — 120 мм). Дата не раніше фактичної.',sowingRecommendationWaiting:'Очікуємо на дані',sowingRecommendationNone:'Не знайдено',sowingRecommendationNoWindow:'За обраними умовами до кінця доступного періоду відповідної дати не знайдено.',sowingRecommendationUnavailable:'—',sowingRecommendationCornOnly:'Рекомендацію за цією таблицею налаштовано для кукурудзи.',pending:'Протокол ще не додано',cropPending:'Модель розвитку та рекомендації для культури «{crop}» буде додано після перевірки джерел.',cornModel:'Модель кукурудзи · пороги GDD і BBCH з пілотної технологічної карти.',noAction:'Для цієї фази окрему дію не зазначено. Продовжуйте польові спостереження.',noCalculation:'Розрахунок дії не виконано.',nextFinal:'Остання фаза технологічної карти',remaining:'До порога {threshold} GDD залишилося {amount} °C·днів.',placeSetup:'Пошук назви місця в Google ще не налаштовано. Погода використовує ваші координати.',placeFound:'{place}. Погода використовує ваші координати.',googleDenied:'Google відхилив запит. Перевірте доступ до API, оплату та обмеження ключа. Погода використовує ваші координати.',googleLimit:'Досягнуто ліміт запитів Google. Погода використовує ваші координати.',googleTimeout:'Google не відповідає. Перевірте, чи дозволений поточний домен сайту для ключа та чи активні Maps JavaScript API і Geocoding API. Погода використовує ваші координати.',placeUnavailable:'Назву місця не вдалося отримати. Погода використовує ваші координати.',invalidCoordinates:'Введіть широту й довготу двома числами. Приклад: 48.178259, 33.121462.',coordinatesUpdated:'Координати оновлено. Шукаємо назву місця…',fieldUpdated:'Місце поля оновлено.',finalStage:'Остання фаза технологічної карти',validDates:'Оберіть коректні дати',soilLoading:'Завантажуємо оцінки ґрунту OpenLandMap для координат поля…',soilUnavailable:'OpenLandMap тимчасово не повертає дані. Спробуйте пізніше.',soilRateLimit:'Досягнуто ліміт запитів сервісу ґрунтових карт. Спробуйте ще раз пізніше.',soilNoData:'Для цих координат немає оцінок ґрунту OpenLandMap.',soilFailed:'Не вдалося завантажити дані OpenLandMap. Перевірте з’єднання та спробуйте ще раз.',soilLoaded:'Оцінки OpenLandMap для вибраного поля завантажено.',waterUnavailable:'Для оцінки потрібні ПВ/ТВ з профілю ґрунту та ET₀ за кожен день періоду.',waterCornOnly:'Оцінку водного балансу поки налаштовано лише для кукурудзи.',waterAt:'На {date}: модельний запас доступної води — {fraction}% від розрахункового діапазону ({available} із {capacity} мм у шарі 0–30 см).',waterLow:'Низький запас вологи: можливий водний стрес. Перевірте фактичний стан поля.',waterModerate:'Середній запас вологи за моделлю. Продовжуйте спостереження за полем.',waterHigh:'Запас вологи достатній за моделлю; істотного дефіциту не виявлено.',waterLoading:'Розраховуємо водний баланс…'},
  en:{loading:'Loading weather…',chooseDates:'Choose a monitoring date on or after the sowing date.',forecastLimit:'The historical weather archive is available through {date}. Choose a monitoring date within the available season.',loadingWeather:'Loading daily weather for the field coordinates…',missingWeather:'Weather data is missing for part of this date range, so the stage was not calculated.',weatherError:'Weather could not be loaded: {error}. Check your connection and try changing a date.',sowingRecommendationNote:'For corn: daily mean air temperature minus 1°C must reach at least 11°C in the soil; night minimum ≥0°C for three days in a row. Water reserve ≥40 mm in the workbook model (initial assumption: 120 mm). Not before the actual sowing date.',sowingRecommendationWaiting:'Waiting for data',sowingRecommendationNone:'Not found',sowingRecommendationNoWindow:'No date meeting these conditions was found by the end of the available period.',sowingRecommendationUnavailable:'—',sowingRecommendationCornOnly:'This worksheet-based recommendation is configured for corn.',pending:'Protocol pending',cropPending:'The {crop} growth model and recommendations will be added after its source data is reviewed.',cornModel:'Corn model · GDD and BBCH thresholds from the pilot technological card.',noAction:'No specific action is listed for this stage. Continue field observations.',noCalculation:'No action calculated.',nextFinal:'Final stage in the technological card',remaining:'{amount} °C·days remaining to the {threshold} GDD threshold.',placeSetup:'Google place-name lookup is not configured yet. Weather uses your coordinates.',placeFound:'{place}. Weather uses your coordinates.',googleDenied:'Google rejected the request. Check API access, billing, and key restrictions. Weather uses your coordinates.',googleLimit:'Google lookup limit reached. Weather uses your coordinates.',googleTimeout:'Google did not respond. Check that this site domain is allowed for the key and that Maps JavaScript API and Geocoding API are enabled. Weather uses your coordinates.',placeUnavailable:'Place name unavailable. Weather uses your coordinates.',invalidCoordinates:'Enter latitude, longitude as two numbers. Example: 48.178259, 33.121462.',coordinatesUpdated:'Coordinates updated. Looking up the place name…',fieldUpdated:'Field location updated.',finalStage:'Final stage in the technological card',validDates:'Choose valid dates',soilLoading:'Loading OpenLandMap estimates for this field…',soilUnavailable:'OpenLandMap is temporarily not returning data. Please try again later.',soilRateLimit:'The soil-map service limit was reached. Please try again later.',soilNoData:'OpenLandMap has no soil estimates for these coordinates.',soilFailed:'Could not load OpenLandMap data. Check your connection and try again.',soilLoaded:'OpenLandMap estimates for this field have loaded.',waterUnavailable:'The estimate needs field-capacity/wilting-point soil data and daily ET₀ for the whole period.',waterCornOnly:'The water-balance estimate is currently configured for corn only.',waterAt:'On {date}: modeled plant-available water is {fraction}% of the estimated range ({available} of {capacity} mm in the 0–30 cm layer).',waterLow:'Low modeled soil-water reserve: water stress is possible. Check actual field conditions.',waterModerate:'Moderate modeled water reserve. Continue monitoring field conditions.',waterHigh:'Modeled water reserve is adequate; no significant deficit is indicated.',waterLoading:'Calculating the water balance…'}
};
let language='uk';
const technologyDescriptions={
  uk:{
    intensive:'Оригінальні преміум-препарати, повний захист і живлення.',
    classic:'Базові оригінальні або пост-патентні препарати.',
    budget:'Бюджетні генерики, мінімум ресурсів.'
  },
  en:{
    intensive:'Original premium products, with full crop protection and nutrition.',
    classic:'Standard technology using basic originator or post-patent products.',
    budget:'Budget generics with minimal inputs.'
  }
};
const technologyYieldRanges={
  uk:{
    corn:{budget:'до 6,0–7,5 т/га',classic:'7,5–10,0 т/га',intensive:'10,5–13,0+ т/га'},
    soybeans:{budget:'до 2,0–2,5 т/га',classic:'2,5–3,5 т/га',intensive:'3,5–4,5+ т/га'},
    wheat:{budget:'до 4,5–5,5 т/га',classic:'5,5–7,5 т/га',intensive:'7,5–9,5+ т/га'},
    sunflower:{budget:'до 2,2–2,8 т/га',classic:'2,8–3,5 т/га',intensive:'3,5–4,2+ т/га'},
    'sugar-beet':{budget:'до 40–50 т/га',classic:'50–65 т/га',intensive:'65–80+ т/га'}
  },
  en:{
    corn:{budget:'up to 6.0–7.5 t/ha',classic:'7.5–10.0 t/ha',intensive:'10.5–13.0+ t/ha'},
    soybeans:{budget:'up to 2.0–2.5 t/ha',classic:'2.5–3.5 t/ha',intensive:'3.5–4.5+ t/ha'},
    wheat:{budget:'up to 4.5–5.5 t/ha',classic:'5.5–7.5 t/ha',intensive:'7.5–9.5+ t/ha'},
    sunflower:{budget:'up to 2.2–2.8 t/ha',classic:'2.8–3.5 t/ha',intensive:'3.5–4.2+ t/ha'},
    'sugar-beet':{budget:'up to 40–50 t/ha',classic:'50–65 t/ha',intensive:'65–80+ t/ha'}
  }
};
function renderTechnologyNote(){
  const note=el('technology-note');
  if(!note)return;
  const technology=el('technology')?.value||'intensive';
  const crop=el('crop')?.value||'corn';
  const base=technologyDescriptions[language][technology]||technologyDescriptions.uk[technology];
  const range=technologyYieldRanges[language][crop]?.[technology];
  const estimate=range?(language==='uk'?` Орієнтовний рівень урожайності за таблицею для Центру та Заходу України: ${range}.`:`Indicative table yield level for central and western Ukraine: ${range}.`):'';
  note.textContent=base+estimate;
}
function message(key,values={}){return (translations[language][key]||translations.uk[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');}
const stageNamesEn={0:'Dry seed in the soil',1:'Start of seed imbibition (water uptake)',3:'Seed fully imbibed',5:'Radicle emerges from the seed',7:'Coleoptile emerges from the seed',9:'Emergence: coleoptile breaks through the soil (crook stage)',10:'First leaf emerges from the coleoptile',11:'First leaf fully unfolded',12:'Two leaves fully unfolded',13:'Three leaves unfolded (end of seed-based nutrition)',14:'Four leaves fully unfolded',15:'Five leaves unfolded (transition to root nutrition)',16:'Six leaves fully unfolded',17:'Seven leaves fully unfolded',18:'Eight leaves unfolded (ear components forming)',19:'Nine or more leaves unfolded',30:'Beginning of stem elongation (nodes extending)',31:'First stem node clearly visible above the soil',32:'Second node above the soil surface',34:'Fourth node above the soil surface',39:'Flag leaf unfolded; tassel tip visible',51:'Tassel tip emerging from the leaf sheath',53:'Beginning of tassel branching',59:'Tassel fully emerged and spread out',61:'Beginning of tassel pollen shed; silks emerging on the ear',63:'Full flowering: middle of tassel shedding pollen',65:'Full flowering: tassel in flower, silks fully receptive',67:'Flowering ends; silks begin to dry',69:'End of flowering; silks completely dry and brown',71:'Watery ripe: kernels blistered, liquid clear',73:'Early milk: kernel contents liquid and white',75:'Mid milk: kernel contents have a cream-like consistency',79:'Kernels have reached final size',83:'Early dough stage',85:'Soft dough stage (kernel dent appears)',87:'Physiological maturity (black layer)',89:'Full biological maturity: ear husks dry',92:'Leaves and stem fully yellowed (dry matter accumulation complete)',97:'Plant fully dried (standing dead above-ground parts)'};
const uiText={uk:{brand:'Прогноз урожайності <span> / ПЛАНУВАННЯ КУЛЬТУР</span>',headerNote:'Повна модель кукурудзи · робоча версія',season:'Планування сільськогосподарського сезону',headline:'Відстежуйте фазу розвитку. Плануйте наступні операції.',intro:'Відстежуйте розвиток культури за накопиченими градусо-днями (GDD). Рекомендації визначаються за орієнтовною фазою BBCH і технологічним протоколом обраної культури.',field:'Ваше поле',go:'Перейти',fieldHint:'Введіть широту й довготу з Google Maps. Приклад: 48.178259, 33.121462.',crop:'Ваша культура',recommendedSowing:'Рекомендована дата сівби',sowing:'Фактична дата сівби',sowingRecommendationNote:'Для кукурудзи: середньодобова температура повітря мінус 1°C має дати щонайменше 11°C у ґрунті; нічний мінімум ≥0°C три дні поспіль. Запас води ≥40 мм за моделлю таблиці (стартове припущення — 120 мм). Дата не раніше фактичної.',monitoring:'Дата моніторингу',technology:'Технологічна схема',operationsPill:'ПЛАН СЕЗОНУ',operationsTitle:'Наступні операції',operationsIntro:'Показуємо весь доступний сезон 2026 за історичним архівом Open-Meteo. Дії після вибраної дати моніторингу є наступними відносно цієї дати; попередні події позначені як минулі.',event:'ПОДІЯ',operation:'ОПЕРАЦІЯ',basis:'ОСНОВА',pastOperations:'Попередні операції цього сезону',protectionPill:'ШКІДНИКИ ТА ХВОРОБИ',protectionTitle:'Сигнали для скаутингу',protectionIntro:'Пороги й фази взяті з нової техкарти. Сигнал означає перевірити поле; модель не призначає обробку без польового підтвердження.',pestScouting:'Шкідники · моніторинг',diseaseRisk:'Хвороби · розрахунковий ризик',diseaseLimit:'Оцінка хвороб попередня: у погодному джерелі немає тривалості зволоження листка, а пороги таблиці позначені як попередні.',soilTitle:'Профіль ґрунту',soilIntro:'Оцінки OpenLandMap: органічний вуглець, реакція ґрунту та орієнтири вологості.',soilRefresh:'Оновити дані',soilWaiting:'Завантажуємо дані для координат поля…',soilPhInterpretation:'Модельний pH {ph}: {meaning} Це орієнтир для оцінки доступності елементів живлення, не заміна аналізу ґрунту.',soilPh_acidic:'кислий діапазон',soilPh_nearNeutral:'слабокислий до нейтрального діапазон',soilPh_alkaline:'лужний діапазон',soilPhUnavailable:'Оцінку pH для цих координат не отримано.',soilDepth:'Показник',soilSoc:'Органічний вуглець (SOC)',soilFc:'ПВ · орієнтир вологоємності',soilPwp:'ТВ · межа в’янення',soilAccuracy:'Глобальні модельні оцінки, не аналіз проби з поля. SOC — органічний вуглець, а не пряме вимірювання гумусу. ПВ — потенційна вологоємність, верхня межа утримання води; ТВ — точка в’янення, нижня межа води, доступної рослинам. Самі ПВ/ТВ не показують, чи є зараз посуха: поточний стан вологості та можливий дефіцит відображаються нижче в окремому водному балансі. pH: <5,5 — кислий ґрунт; 5,5–7,5 — слабокислий/нейтральний діапазон; >7,5 — лужний. Реакція ґрунту впливає на доступність поживних речовин, а оптимум залежить від культури.',soilSource:'OpenLandMap SoilDB',soilWaterSource:'Дані про вологість ґрунту',waterTitle:'Орієнтовна вологість ґрунту',waterIntro:'Орієнтовний баланс води в шарі 0–30 см від 1 березня до дати моніторингу.',waterStart:'Запас доступної води на дату сівби (припущення)',waterMethod:'Початковий запас на 1 березня береться з оцінки Open-Meteo вологості ґрунту; далі додаються опади, а ET₀ × Kc за GDD кукурудзи віднімається після сівби. Модель не враховує полив і стік; надлишок понад ПВ дренується. ПВ/ТВ з карти на глибині 10 см — наближення для шару 0–30 см.',waterSource:'Коефіцієнти кукурудзи FAO',gddLabel:'Накопичено GDD',gddUnit:'°C·днів · базова температура 10°C',stageLabel:'Орієнтовна фаза',daysLabel:'Днів від сівби',daysNote:'Включно з днем сівби',currentStage:'ПОТОЧНА ФАЗА',actionTitle:'Рекомендована дія',actionNote:'Формулювання з технологічної карти. Рекомендації щодо обробок потребують перевірки агрономом перед використанням.',nextStage:'Наступна фаза',weatherNote:'У цьому режимі використовуються історичні погодні дані Open-Meteo за сезон 2026. Це модельна оцінка для регіону, а не вимірювання безпосередньо на полі.',timeline:'Динаміка розвитку',timelineNote:'Кожен рядок показує перший день досягнення нової фази BBCH.',date:'ДАТА',stage:'ФАЗА',howTitle:'Як працює розрахунок',howText:'Щоденний GDD = max(0, середня добова температура − 10°C). Накопичення починається з обраної дати сівби включно. BBCH визначається за найбільшим досягнутим порогом GDD з технологічної карти; фазу можна уточнювати за польовими спостереженнями.',weatherSource:'Дані про погоду надходять від Open-Meteo. BBCH є оцінкою і ще не перевірений за польовими спостереженнями.',footerWeather:'Погодні дані:',privacy:'Конфіденційність',terms:'Умови використання',footerNote:'повна робоча модель кукурудзи · прогноз урожайності ще не реалізовано'},en:{brand:'Yield Forecast <span> / CROP PLANNER</span>',headerNote:'Full corn model · working version',season:'Farming Season Planning',headline:'Know the stage. Plan the next action.',intro:'Track crop development from accumulated growing degree days (GDD). Recommendations are based on the estimated BBCH stage and the selected crop’s technological protocol.',field:'Your Field',go:'Go',fieldHint:'Enter latitude, longitude from Google Maps. Example: 48.178259, 33.121462.',crop:'Your Crop',recommendedSowing:'Recommended sowing date',sowing:'Actual sowing date',sowingRecommendationNote:'For corn: daily mean air temperature minus 1°C must reach at least 11°C in the soil; night minimum ≥0°C for three days in a row. Water reserve ≥40 mm in the workbook model (initial assumption: 120 mm). Not before the actual sowing date.',monitoring:'Monitoring date',technology:'Technology package',operationsPill:'SEASON PLAN',operationsTitle:'Upcoming operations',operationsIntro:'The full available 2026 season uses Open-Meteo historical data. Actions after the selected monitoring date are shown as upcoming relative to that date; earlier events are marked as past.',event:'EVENT',operation:'OPERATION',basis:'BASIS',pastOperations:'Earlier operations this season',protectionPill:'PESTS AND DISEASES',protectionTitle:'Scouting signals',protectionIntro:'Thresholds and stages come from the new crop card. A signal means inspect the field; the model does not prescribe spraying without field confirmation.',pestScouting:'Pests · monitoring',diseaseRisk:'Diseases · modeled risk',diseaseLimit:'Disease estimates are provisional: the weather source has no leaf-wetness duration, and the workbook marks these thresholds as provisional.',soilTitle:'Soil profile',soilIntro:'OpenLandMap estimates of organic carbon, soil reaction and moisture reference points.',soilRefresh:'Refresh data',soilWaiting:'Loading soil data for the field coordinates…',soilPhInterpretation:'Modeled pH {ph}: {meaning}. This is a guide to nutrient availability, not a substitute for a soil test.',soilPh_acidic:'acidic range',soilPh_nearNeutral:'slightly acidic to neutral range',soilPh_alkaline:'alkaline range',soilPhUnavailable:'No pH estimate was returned for these coordinates.',soilDepth:'Indicator',soilSoc:'Soil organic carbon (SOC)',soilFc:'FC · water-holding reference',soilPwp:'WP · wilting threshold',soilAccuracy:'Global model estimates, not field soil-test results. SOC is organic carbon, not a direct humus measurement. Field capacity (FC) is the upper water-retention limit; wilting point (WP) is the lower limit of water available to plants. FC/WP alone do not show whether the field is currently dry; current moisture and possible deficit are shown in the water-balance estimate below. pH: below 5.5 acidic, 5.5–7.5 slightly acidic to neutral, above 7.5 alkaline. Soil reaction affects nutrient availability; the optimum depends on crop.',soilSource:'OpenLandMap SoilDB',soilWaterSource:'OpenLandMap soil-water data',waterTitle:'Estimated soil moisture',waterIntro:'Estimated water balance in the 0–30 cm layer from March 1 through the monitoring date.',waterStart:'Available water at sowing (assumption)',waterMethod:'Initial storage on March 1 comes from Open-Meteo soil-moisture estimates. Rainfall is added, and ET₀ × corn Kc by GDD is subtracted after sowing. The model assumes no irrigation or runoff; water above field capacity drains. Map field-capacity/wilting-point values at 10 cm are proxies for the 0–30 cm layer.',waterSource:'FAO corn crop coefficients',gddLabel:'Accumulated GDD',gddUnit:'°C·days · base temperature 10°C',stageLabel:'Estimated stage',daysLabel:'Days from sowing',daysNote:'Including the sowing day',currentStage:'CURRENT STAGE',actionTitle:'Recommended action',actionNote:'Wording from the technological card. Treatment recommendations require agronomic review before use.',nextStage:'Next stage',weatherNote:'This mode uses Open-Meteo historical weather for the 2026 season. It is a regional model estimate, not a direct measurement at the field.',timeline:'Development timeline',timelineNote:'Each row marks the first day a new BBCH stage was reached.',date:'DATE',stage:'STAGE',howTitle:'How the calculation works',howText:'Daily GDD = max(0, daily average temperature − 10°C). Accumulation starts on the selected sowing date, including that day. BBCH is selected using the highest reached GDD threshold in the technological card; field observations can refine the estimate.',weatherSource:'Weather data comes from Open-Meteo. BBCH is an estimate and has not been checked against field observations.',footerWeather:'Weather data by',privacy:'Privacy',terms:'Terms of Use',footerNote:'full corn working model · numerical yield forecast not yet implemented'}};
function uiMessage(key,values={}){return (uiText[language][key]||uiText.uk[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');}
function setLanguage(next){language=next;document.documentElement.lang=next;document.title=next==='uk'?'Прогноз урожайності · планування культур':'Yield Forecast · Crop planner';document.querySelectorAll('[data-i18n]').forEach(node=>{const key=node.dataset.i18n;node.innerHTML=uiText[next][key]||uiText.uk[key];});const crops=next==='uk'?['Кукурудза','Пшениця','Соя','Соняшник','Цукровий буряк','Ріпак']:['Corn','Wheat','Soybeans','Sunflower','Sugar beet','Rapeseed'];[...el('crop').options].forEach((option,index)=>option.textContent=crops[index]);const technologies=next==='uk'?['Інтенсивна','Класична','Економ']:['Intensive','Classic','Economy'];[...el('technology').options].forEach((option,index)=>option.textContent=technologies[index]);const uk=el('language-uk'),en=el('language-en');if(uk&&en){uk.setAttribute('aria-pressed',String(next==='uk'));en.setAttribute('aria-pressed',String(next==='en'));}try{localStorage.setItem('yield-forecast-language',next);}catch{}renderTechnologyNote();renderSoilState();draw();}
const data=await fetch('./data.json').then(r=>{
  if(!r.ok)throw Error('Unable to load the technological card');
  return r.json();
});
const herbicideData=await fetch('./herbicide-data.json').then(r=>{
  if(!r.ok)throw Error('Unable to load the herbicide plan');
  return r.json();
});
const strategyData=await fetch('./season-strategies.json').then(r=>{
  if(!r.ok)throw Error('Unable to load seasonal operations');
  return r.json();
});
const herbicideProducts=await fetch('./herbicide-products.json').then(r=>{
  if(!r.ok)throw Error('Unable to load herbicide product data');
  return r.json();
});
const protectionData=await fetch('./protection-data.json').then(r=>{
  if(!r.ok)throw Error('Unable to load pest and disease data');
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
let latestPlanEnd='';
let latestSowingDate='';
let latestSeasonStart='';
let latestInitialSoilMoisture=null;
let latestWaterEstimate=null;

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
    daily:'temperature_2m_mean,temperature_2m_min,temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration',
    hourly:params.hourly||'wind_speed_10m,relative_humidity_2m',
    temperature_unit:'celsius',wind_speed_unit:'ms',timezone
  }))url.searchParams.set(key,value);
  const key=url.toString();
  if(!weatherCache.has(key))weatherCache.set(key,(async()=>{
    const response=await fetch(key);
    const body=await response.json();
    if(!response.ok||body.error)throw Error(body.reason||'Weather service is unavailable');
    const dates=body.daily?.time||[];
    const temperatures=body.daily?.temperature_2m_mean||[];
    const temperatureMin=body.daily?.temperature_2m_min||[];
    const temperatureMax=body.daily?.temperature_2m_max||[];
    const rain=body.daily?.precipitation_sum||[];
    const et0=body.daily?.et0_fao_evapotranspiration||[];
    const hourlyTimes=body.hourly?.time||[];
    const hourlyWind=body.hourly?.wind_speed_10m||[];
    const hourlyHumidity=body.hourly?.relative_humidity_2m||[];
    const meanWindForDate=date=>{
      const values=hourlyTimes.flatMap((time,index)=>time.startsWith(date+'T')&&Number.isFinite(hourlyWind[index])?[hourlyWind[index]]:[]);
      return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
    };
    const meanHumidityForDate=date=>{
      const values=hourlyTimes.flatMap((time,index)=>time.startsWith(date+'T')&&Number.isFinite(hourlyHumidity[index])?[hourlyHumidity[index]]:[]);
      return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
    };
    const soilMoistureAtStart=date=>{
      const index=hourlyTimes.findIndex(time=>time.startsWith(`${date}T00:00`));
      if(index<0)return null;
      const top7=body.hourly?.soil_moisture_0_to_7cm?.[index];
      const mid21=body.hourly?.soil_moisture_7_to_28cm?.[index];
      const deep20=body.hourly?.soil_moisture_28_to_100cm?.[index];
      return [top7,mid21,deep20].every(Number.isFinite)?{top7,mid21,deep20}:null;
    };
    return dates.map((date,index)=>({
      date,
      temperature:temperatures[index],
      temperatureMin:temperatureMin[index],
      temperatureMax:temperatureMax[index],
      rain:rain[index],
      et0:et0[index],
      windMean:meanWindForDate(date),
      relativeHumidity:meanHumidityForDate(date),
      soilMoisture:soilMoistureAtStart(date)
    })).filter(day=>Number.isFinite(day.temperature));
  })().catch(error=>{
    weatherCache.delete(key);
    throw error;
  }));
  return weatherCache.get(key);
}

async function loadWeather(sowingDate,planEnd,today){
  const yesterday=addDays(today,-1);
  const latestForecast=addDays(today,15);
  const seasonStart=`${sowingDate.slice(0,4)}-${String(herbicideData.settings.seasonStartMonth).padStart(2,'0')}-${String(herbicideData.settings.seasonStartDay).padStart(2,'0')}`;
  const requests=[];
  if(seasonStart<=yesterday){
    const historyEnd=planEnd<yesterday?planEnd:yesterday;
    if(seasonStart<=historyEnd)requests.push(requestWeather(
      'https://archive-api.open-meteo.com/v1/archive',
      {start_date:seasonStart,end_date:historyEnd}
    ));
  }
  if(planEnd>=today){
    const forecastStart=seasonStart>today?seasonStart:today;
    const forecastEnd=planEnd<latestForecast?planEnd:latestForecast;
    if(forecastStart<=forecastEnd)requests.push(requestWeather(
      'https://api.open-meteo.com/v1/forecast',
      {start_date:forecastStart,end_date:forecastEnd}
    ));
  }
  const initialPromise=seasonStart<=yesterday?requestWeather(
    'https://archive-api.open-meteo.com/v1/archive',
    {start_date:seasonStart,end_date:seasonStart,hourly:'soil_moisture_0_to_7cm,soil_moisture_7_to_28cm,soil_moisture_28_to_100cm'}
  ).then(days=>days.find(day=>day.date===seasonStart)?.soilMoisture||null):Promise.resolve(null);
  const [periods,initialSoilMoisture]=await Promise.all([Promise.all(requests),initialPromise]);
  return {
    days:periods.flat().filter(day=>day.date>=seasonStart&&day.date<=planEnd)
      .sort((a,b)=>a.date.localeCompare(b.date)),
    initialSoilMoisture,
    seasonStart
  };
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
    for(const property of ['soc','phh2o']){
      const cell=document.createElement('td');cell.className='soil-value';
      const value=soilData.properties[property]?.[index];
      const unit=property==='phh2o'?'':property==='soc'?(language==='uk'?' г/кг':' g/kg'):'%';
      cell.textContent=Number.isFinite(value)?`${value.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1})}${unit}`:'—';
      row.append(cell);
    }
    body.append(row);
  }
  const ph=soilData.properties.phh2o?.[0];
  const phNote=el('soil-ph-interpretation');
  if(phNote){
    if(Number.isFinite(ph)){
      const band=ph<5.5?'acidic':ph<=7.5?'nearNeutral':'alkaline';
      phNote.textContent=uiMessage('soilPhInterpretation',{ph:ph.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1}),meaning:uiMessage(`soilPh_${band}`)});
    }else phNote.textContent=uiMessage('soilPhUnavailable');
  }
  renderWaterBalance();
}

function renderWaterBalance(){
  const output=el('water-output');
  if(!output)return;
  if(el('crop').value!=='corn'){
    renderSowingRecommendation(null);
    output.replaceChildren(Object.assign(document.createElement('p'),{className:'muted',textContent:message('waterCornOnly')}));
    latestWaterEstimate=null;renderHerbicideCard(null);
    return;
  }
  const fc=soilData?.properties?.wv0033?.[0];
  const pwp=soilData?.properties?.wv1500?.[0];
  const estimate=latestWeather?.length?estimateCornSoilWater(latestWeather,fc,pwp,latestInitialSoilMoisture,data.stages,latestSowingDate):null;
  latestWaterEstimate=estimate;
  const sowingWater=latestWeather?.length?estimateSowingWaterReserve(latestWeather,latestSowingDate):null;
  renderSowingRecommendation(sowingWater?.timeline||null);
  if(!estimate){
    output.replaceChildren(Object.assign(document.createElement('p'),{className:'muted',textContent:message('waterUnavailable')}));
    renderHerbicideCard(null);
    return;
  }
  const waterDay=estimate.timeline.find(day=>day.date===latestReviewDate)||estimate.timeline.at(-1);
  const fraction=Math.round((waterDay?.capacityMm?waterDay.availableMm/waterDay.capacityMm:0)*100);
  const date=fmt(latestReviewDate);
  const moisture=waterDay?estimate.wiltingPoint+waterDay.availableMm/3:estimate.moisturePercent;
  const reading=document.createElement('p');reading.className='water-reading';
  reading.textContent=message('waterAt',{date,moisture:moisture.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1}),fraction,available:(waterDay?.availableMm??estimate.availableMm).toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1}),capacity:estimate.capacityMm.toLocaleString(language==='uk'?'uk-UA':'en-GB',{maximumFractionDigits:1})});
  const range=document.createElement('div');range.className='water-range';
  const low=document.createElement('span');low.textContent=language==='uk'?'ТВ · нижня межа доступної води':'Wilting point · lower water limit';
  const high=document.createElement('span');high.textContent=language==='uk'?'ПВ · верхня межа утримання води':'Field capacity · upper water limit';
  range.append(low,high);
  const bar=document.createElement('div');bar.className='water-bar';bar.setAttribute('role','img');bar.setAttribute('aria-label',`${fraction}% ${language==='uk'?'доступного запасу води':'of available water'} between wilting point and field capacity`);
  const marker=document.createElement('div');marker.className='water-marker';marker.style.width=`${fraction}%`;bar.append(marker);
  const interpretation=document.createElement('p');interpretation.className='muted';
  interpretation.textContent=waterDay?.waterStress?message('waterLow'):message(fraction>70?'waterHigh':'waterModerate');
  output.replaceChildren(reading,range,bar,interpretation);
  renderHerbicideCard(estimate);
}

function renderSowingRecommendation(waterTimeline){
  const dateField=el('recommended-sowing');
  const note=el('sowing-recommendation-note');
  if(!dateField||!note)return;
  if(el('crop').value!=='corn'){
    dateField.value=message('sowingRecommendationUnavailable');
    note.textContent=message('sowingRecommendationCornOnly');
    return;
  }
  if(!latestWeather?.length||!waterTimeline||!latestSowingDate){
    dateField.value=message('sowingRecommendationWaiting');
    note.textContent=message('sowingRecommendationNote');
    return;
  }
  const date=recommendCornSowingDate(latestWeather,waterTimeline,latestSowingDate);
  if(!date){
    dateField.value=message('sowingRecommendationNone');
    note.textContent=message('sowingRecommendationNoWindow');
    return;
  }
  dateField.value=fmt(date);
  note.textContent=message('sowingRecommendationNote');
}

function renderHerbicideCard(estimate){
  const summary=el('herbicide-summary');
  const windowsNode=el('herbicide-windows');
  const actions=el('herbicide-actions');
  if(!summary||!windowsNode||!actions)return;
  windowsNode.replaceChildren();actions.replaceChildren();
  summary.classList.remove('is-warning');
  if(el('crop').value!=='corn'){
    summary.textContent=herbicideMessage('pending');summary.classList.add('is-warning');return;
  }
  if(!latestWeather||!estimate||!latestSowingDate||!latestReviewDate){
    summary.textContent=herbicideMessage('waiting');return;
  }
  const settings={...herbicideData.settings,seasonStart:latestSeasonStart};
  const result=findHerbicideWindows(latestWeather,data.stages,herbicideData.weeds,settings,latestSowingDate,latestPlanEnd||latestReviewDate,estimate.timeline);
  const selected=result.daily.find(day=>day.date===latestReviewDate);
  if(selected?.eligible)summary.textContent=herbicideMessage('currentEligible',{date:fmt(selected.date)});
  else if(!selected||!estimate.timeline.length){summary.textContent=herbicideMessage('needData');summary.classList.add('is-warning');}
  else if(result.eligible.some(day=>day.date>latestReviewDate)){
    const ranges=[];
    for(const day of result.eligible.filter(day=>day.date>latestReviewDate)){
      const last=ranges.at(-1);
      if(last&&addDays(last.end,1)===day.date)last.end=day.date;
      else ranges.push({start:day.date,end:day.date});
    }
    const dates=ranges.map(range=>herbicideMessage(range.start===range.end?'single':'range',{date:fmt(range.start),start:fmt(range.start),end:fmt(range.end)})).join(', ');
    summary.textContent=herbicideMessage('currentBlocked',{summary:herbicideMessage('windowsExist',{dates})});
    ranges.forEach(range=>{
      const pill=document.createElement('span');pill.className='window-range';
      pill.textContent=herbicideMessage(range.start===range.end?'single':'range',{date:fmt(range.start),start:fmt(range.start),end:fmt(range.end)});
      windowsNode.append(pill);
    });
  }else{
    summary.textContent=herbicideMessage('currentBlocked',{summary:herbicideMessage('noWindows')});
    summary.classList.add('is-warning');
  }
  if(selected?.eligible&&!result.eligible.some(day=>day.date===selected.date))result.eligible.push(selected);
  if(result.eligible.some(day=>day.date>latestReviewDate)&&!windowsNode.childElementCount){
    result.eligible=result.eligible.filter(day=>day.date>latestReviewDate);
    result.eligible.sort((a,b)=>a.date.localeCompare(b.date));
    const ranges=[];
    for(const day of result.eligible){const last=ranges.at(-1);if(last&&addDays(last.end,1)===day.date)last.end=day.date;else ranges.push({start:day.date,end:day.date});}
    ranges.forEach(range=>{const pill=document.createElement('span');pill.className='window-range';pill.textContent=herbicideMessage(range.start===range.end?'single':'range',{date:fmt(range.start),start:fmt(range.start),end:fmt(range.end)});windowsNode.append(pill);});
  }
  const rows=selected?.weedStages||[];
  for(const weed of rows){
    const row=document.createElement('tr');
    const name=document.createElement('td');name.textContent=language==='uk'?weed.nameUk:weed.nameEn;
    const phase=document.createElement('td');phase.className=`stage-tag ${weed.bbch>=settings.weedBbchMin&&weed.bbch<=settings.weedBbchMax?'is-target':'is-outside'}`;phase.textContent=`BBCH ${String(weed.bbch).padStart(2,'0')} · ${weed.bbch>=settings.weedBbchMin&&weed.bbch<=settings.weedBbchMax?herbicideMessage('inside'):herbicideMessage('outside')}`;
    const matches=selected.cornStage?productsForWeed(weed,selected.cornStage.bbch):[];
    const product=document.createElement('td');product.textContent=matches.length?matches.map(item=>`${item.product} · ${item.activeIngredient}`).join('; '):(language==='uk'?'У техкарті не знайдено для цієї схеми':'No matching product in the card');
    const dose=document.createElement('td');dose.textContent=matches.length?matches.map(productRate).join('; '):'—';
    const efficacy=document.createElement('td');efficacy.textContent=`${Math.round(weed.efficacy*100)}%`;
    const status=document.createElement('td');status.textContent=matches.length?[...new Set(matches.map(productStatus))].join('; '):'—';
    row.append(name,phase,product,dose,efficacy,status);actions.append(row);
  }
  if(selected&&!selected.eligible){
    const statusRow=document.createElement('tr');const cell=document.createElement('td');cell.colSpan=6;cell.className='muted';
    const reasonKeys=[...new Set(selected.reasons)];
    cell.textContent=reasonKeys.map(key=>{
      if(key==='cornStage')return herbicideMessage('cornStage',{bbch:selected.cornStage?String(selected.cornStage.bbch).padStart(2,'0'):'—'});
      return herbicideMessage(key);
    }).join('; ');
    statusRow.append(cell);actions.append(statusRow);
  }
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
  el('operations')?.replaceChildren();
  el('past-operations')?.replaceChildren();
  el('pest-alerts')?.replaceChildren();
  el('disease-alerts')?.replaceChildren();
}

function renderOperations(result,sowingDate,referenceDate,today){
  const futureNode=el('operations');
  const pastNode=el('past-operations');
  if(!futureNode||!pastNode)return;
  futureNode.replaceChildren();pastNode.replaceChildren();
  const strategy=strategyData.strategies[el('technology')?.value||'intensive'];
  const events=[];
  const preSowingDate=addDays(sowingDate,-1);
  if(preSowingDate>=latestSeasonStart&&preSowingDate<=latestPlanEnd){
    events.push({date:preSowingDate,label:language==='uk'?'До сівби':'Pre-sowing',action:strategy.preSowing,bbch:null});
  }
  const boundaries=strategy.ranges.map((range,index)=>({
    range,
    minBbch:index===0?0:strategy.ranges[index-1].maxBbch+1,
    maxBbch:range.maxBbch
  }));
  boundaries.push({range:{action:strategy.afterLastRange},minBbch:strategy.ranges.at(-1).maxBbch+1,maxBbch:Infinity});
  const seen=new Set();
  for(const day of result.timeline){
    const bucket=boundaries.findIndex(item=>day.stage.bbch>=item.minBbch&&day.stage.bbch<=item.maxBbch);
    if(bucket<0||seen.has(bucket))continue;
    seen.add(bucket);
    let action=boundaries[bucket].range.action;
    if(!action||action==='—')continue;
    const technologyCode={intensive:'INTENSIVE',classic:'CLASSIC',budget:'BUDGET'}[el('technology')?.value||'intensive'];
    const fertilizers=protectionData.fertilizers.filter(item=>
      item.technology===technologyCode
      &&['FOLIAR','SOIL_TOPDRESS'].includes(item.method)
      &&day.stage.bbch>=Number(item.bbchMin)
      &&day.stage.bbch<=Number(item.bbchMax)
    );
    if(fertilizers.length){
      const fertilizerText=fertilizers.map(item=>{
        const range=`${item.rateMin}–${item.rateMax} ${item.unit}`;
        const conditions=[item.soilMoistureMin!=null?(language==='uk'?`ґрунтова волога ≥${item.soilMoistureMin}%`:`soil moisture ≥${item.soilMoistureMin}%`):'',item.temperatureMax!=null?(language==='uk'?`T ≤${item.temperatureMax}°C`:`T ≤${item.temperatureMax}°C`):''].filter(Boolean).join(', ');
        return `${item.product} (${range})${conditions?` — ${language==='uk'?'умови':'conditions'}: ${conditions}`:''}`;
      }).join('\n');
      action+=`\n${language==='uk'?'Живлення за техкартою':'Fertilizer plan'}: ${fertilizerText}`;
    }
    events.push({date:day.date,label:`BBCH ${String(day.stage.bbch).padStart(2,'0')} · ${stageName(day.stage)}`,action,bbch:day.stage.bbch});
  }
  events.sort((a,b)=>a.date.localeCompare(b.date));
  const append=(parent,event,isPast)=>{
    const row=document.createElement('tr');
    if(isPast)row.className='past-operation';
    const date=document.createElement('td');date.textContent=fmt(event.date);
    const phase=document.createElement('td');phase.textContent=event.label;
    const action=document.createElement('td');action.className='operation-copy';action.textContent=event.action;
    const basis=document.createElement('td');basis.textContent=event.date<today
      ?(language==='uk'?'Архів погоди · розрахунок':'Weather archive · modeled')
      :(language==='uk'?'Прогноз погоди · розрахунок':'Weather forecast · modeled');
    row.append(date,phase,action,basis);parent.append(row);
  };
  const upcoming=events.filter(event=>event.date>referenceDate);
  const past=events.filter(event=>event.date<=referenceDate);
  upcoming.slice(0,12).forEach(event=>append(futureNode,event,false));
  past.slice(-8).reverse().forEach(event=>append(pastNode,event,true));
  if(!futureNode.childElementCount){
    const row=document.createElement('tr');const cell=document.createElement('td');cell.colSpan=4;
    cell.className='muted';cell.textContent=language==='uk'?'Після вибраної дати моніторингу до кінця доступного періоду немає запланованих операцій.':'No operations are scheduled after the selected monitoring date within the available weather period.';
    row.append(cell);futureNode.append(row);
  }
}

function renderProtectionPlan(cornResult,sowingDate,referenceDate,today,planEnd){
  const pestNode=el('pest-alerts');
  const diseaseNode=el('disease-alerts');
  if(!pestNode||!diseaseNode)return;
  pestNode.replaceChildren();diseaseNode.replaceChildren();
  const renderNotice=(node,text)=>{const p=document.createElement('p');p.className='muted';p.textContent=text;node.append(p);};
  const pests=findPestScoutingAlerts(latestWeather,protectionData.pests,sowingDate,data.stages,referenceDate,planEnd);
  if(!pests.length)renderNotice(pestNode,language==='uk'?'Після вибраної дати моніторингу в доступній історії сезону немає розрахункового вікна моніторингу.':'No modeled pest-monitoring window is active after the selected monitoring date in the available season history.');
  for(const pest of pests){
    const item=document.createElement('article');item.className='protection-item';
    const heading=document.createElement('strong');heading.textContent=`${fmt(pest.date)} · ${pest.name}`;
    const text=document.createElement('p');text.textContent=`${language==='uk'?'Моніторинг':'Monitor'}: ${pest.monitoring||'—'}. ${language==='uk'?'Цільова фаза':'Target stage'}: BBCH ${pest.cornBbchMin}–${pest.cornBbchMax}; ${language==='uk'?'поріг ЕПШ':'economic threshold'}: ${pest.economicThreshold||'—'}.`;
    item.append(heading,text);
    if(pest.damage){const note=document.createElement('p');note.className='muted';note.textContent=pest.damage;item.append(note);}
    pestNode.append(item);
  }
  const diseases=findDiseaseRiskAlerts(latestWeather,protectionData.diseases,cornResult.timeline,referenceDate,planEnd);
  if(!diseases.length)renderNotice(diseaseNode,language==='uk'?'Після вибраної дати в історичних погодних даних не розраховано сигналу підвищеного ризику.':'No elevated modeled disease risk was calculated after the selected monitoring date in the historical weather data.');
  for(const disease of diseases){
    const item=document.createElement('article');item.className=`protection-item ${disease.level==='high'?'is-risk-high':'is-risk-medium'}`;
    const level=language==='uk'?(disease.level==='high'?'Високий розрахунковий індекс':'Підвищений розрахунковий індекс'):(disease.level==='high'?'High modeled index':'Elevated modeled index');
    const heading=document.createElement('strong');heading.textContent=`${fmt(disease.date)} · ${disease.name} · ${level} ${Math.round(disease.risk*100)}%`;
    const detail=document.createElement('p');detail.textContent=`BBCH ${String(disease.stage.bbch).padStart(2,'0')} · ${language==='uk'?'розрахунковий пік':'modeled peak'} ${Math.round(disease.peakRisk*100)}% (${fmt(disease.peakDate)})`;
    const action=document.createElement('p');action.className='muted';action.textContent=language==='uk'?'Перевірити поле та посилити скаутинг. Це не автоматична рекомендація фунгіциду.':'Inspect the field and increase scouting. This is not an automatic fungicide recommendation.';
    item.append(heading,detail,action);diseaseNode.append(item);
  }
}

function drawResult(weatherResult,sowingDate,reviewDate,planEnd,today){
  const {days:weather,initialSoilMoisture,seasonStart}=weatherResult;
  const expected=daysBetween(seasonStart,planEnd)+1;
  const complete=weather.length===expected&&weather.every((day,index)=>
    day.date===addDays(seasonStart,index)
  );
  if(!complete){
    latestWeather=null;latestInitialSoilMoisture=initialSoilMoisture;latestSeasonStart=seasonStart;latestSowingDate=sowingDate;latestReviewDate=reviewDate;latestPlanEnd=planEnd;renderWaterBalance();
    clearResults();
    el('error').textContent=message('missingWeather');
    return;
  }
  latestWeather=weather;latestInitialSoilMoisture=initialSoilMoisture;latestSeasonStart=seasonStart;latestSowingDate=sowingDate;latestReviewDate=reviewDate;latestPlanEnd=planEnd;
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
  const forecastResult=calculate(weather,data.stages,sowingDate,planEnd);
  renderOperations(forecastResult,sowingDate,reviewDate,today);
  renderProtectionPlan(forecastResult,sowingDate,reviewDate,today,planEnd);
}

let activeRequest=0;
async function draw(){
  const requestId=++activeRequest;
  latestWeather=null;
  latestWaterEstimate=null;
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
  const seasonYear=sowingDate?.slice(0,4)||today.slice(0,4);
  const seasonEnd=`${seasonYear}-12-31`;
  const archiveEnd=addDays(today,-1);
  const planEnd=seasonEnd<archiveEnd?seasonEnd:archiveEnd;
  el('error').textContent='';
  if(!sowingDate||!reviewDate||sowingDate>reviewDate){
    clearResults();
    el('error').textContent=message('chooseDates');
    return;
  }
  if(reviewDate>planEnd){
    clearResults();
    el('error').textContent=message('forecastLimit',{date:fmt(planEnd)});
    return;
  }
  clearResults('Loading weather…');
  el('error').textContent=message('loadingWeather');
  try{
    const weather=await loadWeather(sowingDate,planEnd,today);
    if(requestId!==activeRequest)return;
    drawResult(weather,sowingDate,reviewDate,planEnd,today);
  }catch(error){
    if(requestId!==activeRequest)return;
    clearResults();
    renderWaterBalance();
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
el('language-uk').addEventListener('click',()=>{setLanguage('uk');applyHerbicideLanguage();renderHerbicideCard(latestWaterEstimate);});
el('language-en').addEventListener('click',()=>{setLanguage('en');applyHerbicideLanguage();renderHerbicideCard(latestWaterEstimate);});
try{const savedLanguage=localStorage.getItem('yield-forecast-language');if(savedLanguage==='en')setLanguage('en');else setLanguage('uk');}catch{setLanguage('uk');}
applyHerbicideLanguage();
el('crop').addEventListener('change',()=>{renderTechnologyNote();draw();});
el('technology').addEventListener('change',()=>{renderTechnologyNote();draw();});
for(const id of ['sowing','review'])el(id).addEventListener('change',draw);
draw();
loadSoilProfile();
