import {calculate} from './model.js';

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
const googleMapsApiKey='AIzaSyBk92fEYWI9nvf76yB-CY9MuhsMY3mWhMc';
const locationStorageKey='yield-forecast-field-location';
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

function parseCoordinates(value){
  const matches=[...value.matchAll(/(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)/g)];
  const match=matches.at(-1);
  if(!match)return null;
  const latitude=Number(match[1]);
  const longitude=Number(match[2]);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)
    ||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
  return {latitude,longitude};
}

function applyLocation(latitude,longitude,label,status='Field location updated.'){
  fieldLocation={latitude,longitude,label};
  try{localStorage.setItem(locationStorageKey,JSON.stringify({latitude,longitude}));}catch{}
  el('active-location').textContent=label;
  el('location-status').textContent=status;
  draw();
}

let geocoderPromise;
function loadGoogleGeocoder(){
  if(window.google?.maps?.Geocoder)return Promise.resolve(new window.google.maps.Geocoder());
  if(geocoderPromise)return geocoderPromise;
  geocoderPromise=new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(error,geocoder)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timeout);
      delete window.yieldForecastGoogleMapsReady;
      if(error)reject(error);else resolve(geocoder);
    };
    const timeout=setTimeout(()=>finish(Error('Google Maps did not respond in time.')),15000);
    window.yieldForecastGoogleMapsReady=async()=>{
      try{
        const {Geocoder}=await window.google.maps.importLibrary('geocoding');
        finish(null,new Geocoder());
      }catch(error){finish(error);}
    };
    window.gm_authFailure=()=>finish(Error('Google Maps rejected the API key. Check its website and API restrictions.'));
    const script=document.createElement('script');
    script.async=true;
    script.src=`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleMapsApiKey)}&loading=async&callback=yieldForecastGoogleMapsReady&v=weekly`;
    script.onerror=()=>finish(Error('Google Maps could not be loaded.'));
    document.head.append(script);
  }).catch(error=>{
    geocoderPromise=null;
    throw error;
  });
  return geocoderPromise;
}

function formatPlaceName(result){
  const components=result.address_components||[];
  const find=type=>components.find(component=>component.types.includes(type))?.long_name;
  const parts=[
    find('locality')||find('postal_town')||find('sublocality_level_1'),
    find('administrative_area_level_2'),
    find('administrative_area_level_1'),
    find('country')
  ].filter(Boolean);
  return [...new Set(parts)].join(', ')||result.formatted_address||'';
}

function placeLookupMessage(error){
  const message=String(error?.message||error?.code||'').toLowerCase();
  if(message.includes('google maps rejected')||message.includes('request_denied')
    ||message.includes('not authorized')||message.includes('referer')
    ||message.includes('billing')||message.includes('not activated')){
    return 'Google Maps rejected the request. Check that Maps JavaScript API and Geocoding API are enabled, billing is active, and this website is allowed for the key. Weather still uses your coordinates.';
  }
  if(message.includes('over_query_limit')||message.includes('quota')){
    return 'Google Maps quota was reached. Weather still uses your coordinates.';
  }
  if(message.includes('did not return a place name')){
    return 'Google Maps found no place name for these coordinates. Weather still uses your coordinates.';
  }
  return 'Google Maps could not return a place name. Check your connection and key settings. Weather still uses your coordinates.';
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

let activeLocationLookup=0;
el('location-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const coordinates=parseCoordinates(el('location-query').value);
  if(!coordinates){
    el('location-status').textContent='Enter valid Google Maps coordinates as latitude, longitude (for example, 50.258679, 34.043516).';
    return;
  }
  const lookupId=++activeLocationLookup;
  const label=`Field location (${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)})`;
  applyLocation(coordinates.latitude,coordinates.longitude,label,'Finding the place name…');
  try{
    const geocoder=await loadGoogleGeocoder();
    const {results}=await geocoder.geocode({location:{lat:coordinates.latitude,lng:coordinates.longitude}});
    if(lookupId!==activeLocationLookup)return;
    const placeName=results?.length?formatPlaceName(results[0]):'';
    if(!placeName)throw Error('Google Maps did not return a place name.');
    fieldLocation={...fieldLocation,label:placeName};
    el('active-location').textContent=placeName;
    el('location-status').textContent='';
  }catch(error){
    if(lookupId!==activeLocationLookup)return;
    el('location-status').textContent=placeLookupMessage(error);
  }
});
el('location-query').value=`${fieldLocation.latitude}, ${fieldLocation.longitude}`;
el('active-location').textContent=fieldLocation.label;
for(const id of ['sowing','review'])el(id).addEventListener('change',draw);
draw();
