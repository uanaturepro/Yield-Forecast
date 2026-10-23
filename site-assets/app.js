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
  const input=el('location-query').value.trim();
  const isLink=/^https?:\/\//i.test(input);
  if(!isLink){
    const coordinates=parseCoordinates(input);
    if(!coordinates){
      el('location-status').textContent='Paste a Google Maps share link or enter latitude, longitude.';
      return;
    }
    ++activeLocationLookup;
    const label=`Field location (${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)})`;
    applyLocation(coordinates.latitude,coordinates.longitude,label,'Coordinates updated. Paste a Google Maps link to show the place name.');
    return;
  }
  const lookupId=++activeLocationLookup;
  el('location-status').textContent='Reading the Google Maps link…';
  try{
    const response=await fetch('/api/resolve-maps-link',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:input})
    });
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'Could not read this Google Maps link.');
    if(lookupId!==activeLocationLookup)return;
    const label=result.label||`Field location (${result.latitude.toFixed(6)}, ${result.longitude.toFixed(6)})`;
    applyLocation(result.latitude,result.longitude,label,'Google Maps location applied.');
  }catch(error){
    if(lookupId!==activeLocationLookup)return;
    el('location-status').textContent=error.message||'Could not read this Google Maps link. Check that it points to a pinned place.';
  }
});
el('location-query').value=`${fieldLocation.latitude}, ${fieldLocation.longitude}`;
el('active-location').textContent=fieldLocation.label;
for(const id of ['sowing','review'])el(id).addEventListener('change',draw);
draw();
