import {calculate,parseCoordinates} from './model.js';

const el=id=>document.getElementById(id);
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

const fmt=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{
  day:'numeric',month:'short',year:'numeric',timeZone:'UTC'
});
const utcDay=date=>Date.parse(date+'T00:00:00Z');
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
    daily:'temperature_2m_mean,precipitation_sum',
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
    return dates.map((date,index)=>({
      date,
      temperature:temperatures[index],
      rain:rain[index]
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
  draw();
}

async function lookUpPlaceName(latitude,longitude,lookupId){
  const apiKey=document.querySelector('meta[name="google-maps-api-key"]')?.content;
  if(!apiKey){
    el('location-status').textContent='Google place-name lookup is not configured yet. Weather still uses your coordinates.';
    return;
  }
  try{
    const geocoder=await getGoogleGeocoder(apiKey);
    const results=await new Promise((resolve,reject)=>{
      geocoder.geocode({location:{lat:latitude,lng:longitude},language:'en'},(places,status)=>{
        if(status!=='OK'||!places?.length){reject(Error(status));return;}
        resolve(places);
      });
    });
    if(lookupId!==activePlaceLookup||fieldLocation.latitude!==latitude||fieldLocation.longitude!==longitude)return;
    const label=getGoogleAdministrativeLabel(results);
    if(!label)throw Error('No place name was returned.');
    fieldLocation={...fieldLocation,label};
    if(el('active-location'))el('active-location').textContent=label;
    el('location-status').textContent='Place name found by Google Maps. Weather still uses your coordinates.';
  }catch(error){
    if(lookupId!==activePlaceLookup)return;
    el('location-status').textContent=error.message==='REQUEST_DENIED'
      ?'Google rejected the lookup. Check API access, billing, and this website’s key restriction. Weather still uses your coordinates.'
      :error.message==='OVER_QUERY_LIMIT'
        ?'Google lookup limit reached. Weather still uses your coordinates.'
        :'Place name unavailable. Weather still uses your coordinates.';
  }
}

function getGoogleGeocoder(apiKey){
  if(window.google?.maps?.Geocoder)return Promise.resolve(new window.google.maps.Geocoder());
  if(googleGeocoderPromise)return googleGeocoderPromise;
  googleGeocoderPromise=new Promise((resolve,reject)=>{
    const callbackName='__yieldForecastGoogleMapsReady';
    const script=document.createElement('script');
    const url=new URL('https://maps.googleapis.com/maps/api/js');
    url.searchParams.set('key',apiKey);
    url.searchParams.set('loading','async');
    url.searchParams.set('callback',callbackName);
    script.src=url.toString();
    script.async=true;
    window[callbackName]=()=>{
      delete window[callbackName];
      const Geocoder=window.google?.maps?.Geocoder;
      Geocoder?resolve(new Geocoder()):reject(Error('Google Maps did not initialize.'));
    };
    script.onerror=()=>{
      delete window[callbackName];
      reject(Error('Google Maps did not load.'));
    };
    document.head.append(script);
  });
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
    clearResults();
    el('error').textContent='Weather data is missing for part of this date range, so the stage was not calculated.';
    return;
  }
  el('error').textContent='';
  const result=calculate(weather,data.stages,sowingDate,reviewDate);
  const stage=result.stage;
  el('gdd').textContent=stage?result.gdd.toFixed(1):'—';
  el('bbch').textContent=stage?'BBCH '+String(stage.bbch).padStart(2,'0'):'—';
  el('phase').textContent=stage?.name||'Select valid dates';
  el('days').textContent=stage?result.timeline.length:'—';
  el('action').textContent=stage?(stage.action&&stage.action!=='—'?stage.action:'No specific action listed for this stage. Continue field observations.'):'No action calculated.';
  const next=stage&&data.stages.find(item=>item.threshold>stage.threshold);
  el('next').textContent=next?`BBCH ${String(next.bbch).padStart(2,'0')} · ${next.name}`:stage?'Final stage in the technological card':'—';
  el('remaining').textContent=next?`${(next.threshold-result.gdd).toFixed(1)} °C·days remaining to the ${next.threshold} GDD threshold.`:'';
  el('progress').value=next?Math.min(100,100*(result.gdd-stage.threshold)/(next.threshold-stage.threshold)):stage?100:0;
  el('timeline').replaceChildren();
  let last=-1;
  for(const day of result.timeline){
    if(day.stage.bbch===last)continue;
    last=day.stage.bbch;
    const row=document.createElement('tr');
    for(const text of [fmt(day.date),String(day.stage.bbch).padStart(2,'0'),day.gdd.toFixed(1),day.stage.name]){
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
  const crop=el('crop').value;
  if(crop!=='corn'){
    clearResults('Protocol pending');
    el('error').textContent='';
    el('crop-status').textContent=`The ${el('crop').selectedOptions[0].text} growth model and recommendations will be added after its source protocol is reviewed.`;
    return;
  }
  el('crop-status').textContent='Corn model · GDD and BBCH thresholds from the pilot technological card.';
  const sowingDate=el('sowing').value;
  const reviewDate=el('review').value;
  const today=todayInKyiv();
  el('error').textContent='';
  if(!sowingDate||!reviewDate||sowingDate>reviewDate){
    clearResults();
    el('error').textContent='Choose a review date on or after the sowing date.';
    return;
  }
  if(reviewDate>addDays(today,15)){
    clearResults();
    el('error').textContent=`Forecasts are available up to ${fmt(addDays(today,15))}. Choose an earlier review date.`;
    return;
  }
  clearResults('Loading weather…');
  el('error').textContent=`Loading daily weather for ${fieldLocation.label}…`;
  try{
    const weather=await loadWeather(sowingDate,reviewDate,today);
    if(requestId!==activeRequest)return;
    drawResult(weather,sowingDate,reviewDate);
  }catch(error){
    if(requestId!==activeRequest)return;
    clearResults();
    el('error').textContent=`Weather could not be loaded: ${error.message}. Check your connection and try changing a date again.`;
  }
}

el('location-form').addEventListener('submit',event=>{
  event.preventDefault();
  const coordinates=parseCoordinates(el('location-query').value);
  if(!coordinates){
    el('location-status').textContent='Enter latitude, longitude as two numbers. Example: 48.178259, 33.121462.';
    return;
  }
  const label=`Field location (${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)})`;
  const lookupId=++activePlaceLookup;
  applyLocation(coordinates.latitude,coordinates.longitude,label,'Coordinates updated. Looking up the place name…');
  lookUpPlaceName(coordinates.latitude,coordinates.longitude,lookupId);
});
el('location-query').value=`${fieldLocation.latitude}, ${fieldLocation.longitude}`;
if(el('active-location'))el('active-location').textContent=fieldLocation.label;
el('crop').addEventListener('change',draw);
for(const id of ['sowing','review'])el(id).addEventListener('change',draw);
draw();
