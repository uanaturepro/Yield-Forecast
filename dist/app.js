import {calculate} from './model.js';
const el=id=>document.getElementById(id);
const data=await fetch('./data.json').then(r=>{if(!r.ok)throw Error('Unable to load technological card');return r.json()});
const fmt=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
function draw(){
 const sow=el('sowing').value, end=el('review').value;
 const expected=Math.round((new Date(end)-new Date(sow))/86400000)+1;
 const complete=data.weather.filter(d=>d.date>=sow&&d.date<=end).length===expected;
 const valid=sow&&end&&sow<=end&&sow>=data.weather[0].date&&end<=data.weather.at(-1).date&&complete;
 el('error').textContent=valid?'':`Choose a review date on or after sowing, within the example weather period: ${fmt(data.weather[0].date)}–${fmt(data.weather.at(-1).date)}.`;
 if(sow&&end&&sow<=end&&!complete)el('error').textContent='Weather is missing for part of this date range. Select a complete period; the example has no records for 15–20 September.';
 const result=calculate(valid?data.weather:[],data.stages,sow,end);
 const stage=result.stage;
 el('gdd').textContent=stage?result.gdd.toFixed(1):'—';el('bbch').textContent=stage?'BBCH '+String(stage.bbch).padStart(2,'0'):'—';
 el('phase').textContent=stage?.name||'Select valid dates';el('days').textContent=stage?result.timeline.length:'—';
 el('action').textContent=stage?(stage.action&&stage.action!=='—'?stage.action:'No specific action listed for this stage. Continue field observations.'):'No action calculated.';
 const next=stage&&data.stages.find(s=>s.threshold>stage.threshold);
 el('next').textContent=next?`BBCH ${String(next.bbch).padStart(2,'0')} · ${next.name}`:stage?'Final stage in the technological card':'—';
 el('remaining').textContent=next?`${(next.threshold-result.gdd).toFixed(1)} °C·days remaining to the ${next.threshold} GDD threshold.`:'';
 el('progress').value=next?Math.min(100,100*(result.gdd-stage.threshold)/(next.threshold-stage.threshold)):stage?100:0;
 el('timeline').replaceChildren();let last=-1;
 for(const day of result.timeline){if(day.stage.bbch===last)continue;last=day.stage.bbch;const row=document.createElement('tr');for(const text of [fmt(day.date),String(day.stage.bbch).padStart(2,'0'),day.gdd.toFixed(1),day.stage.name]){const td=document.createElement('td');td.textContent=text;row.append(td)}el('timeline').append(row)}
}
for(const id of ['sowing','review'])el(id).addEventListener('change',draw);draw();
