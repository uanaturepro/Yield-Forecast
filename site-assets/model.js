const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function stageAtGdd(gdd,stages){
  return [...stages].reverse().find(stage=>stage.threshold<=gdd)||stages[0];
}

export function calculate(weather, stages, sowingDate, asOf) {
  let gdd = 0;
  const timeline = [];
  for (const day of [...weather].sort((a,b)=>a.date.localeCompare(b.date))) {
    if (day.date < sowingDate || day.date > asOf) continue;
    gdd += Math.max(0, day.temperature - 10);
    const stage = stageAtGdd(gdd,stages);
    timeline.push({...day,gdd,stage});
  }
  return {gdd,timeline,stage:timeline.at(-1)?.stage ?? null};
}

function cornCropCoefficient(gdd){
  if(gdd<100)return 0.4;
  if(gdd<350)return 0.7;
  if(gdd<800)return 1.15;
  if(gdd<1200)return 1.05;
  return 0.6;
}

export function estimateCornSoilWater(weather,fieldCapacity,wiltingPoint,initialMoisture,stages,sowingDate){
  if(!Number.isFinite(fieldCapacity)||!Number.isFinite(wiltingPoint)
    ||fieldCapacity<=wiltingPoint||wiltingPoint<0||fieldCapacity>100)return null;
  if(!initialMoisture||![initialMoisture.top7,initialMoisture.mid21,initialMoisture.deep20].every(Number.isFinite))return null;
  const totalAvailable=(fieldCapacity-wiltingPoint)*3;
  const capacityMm=totalAvailable;
  const startingWaterMm=initialMoisture.top7*70+initialMoisture.mid21*210+initialMoisture.deep20*20;
  let availableMm=clamp(startingWaterMm-wiltingPoint*3,0,totalAvailable);
  let cornGdd=0;
  const timeline=[];
  for(const day of [...weather].sort((a,b)=>a.date.localeCompare(b.date))){
    if(!Number.isFinite(day.rain)||!Number.isFinite(day.et0)||!Number.isFinite(day.temperature))return null;
    if(day.date>=sowingDate)cornGdd+=Math.max(0,day.temperature-10);
    const kc=day.date>=sowingDate?cornCropCoefficient(cornGdd):0;
    const etc=Math.max(0,day.et0)*kc;
    const depletion=Math.max(0,totalAvailable-availableMm);
    const p=clamp(0.55+0.04*(5-etc),0.1,0.8);
    const readilyAvailable=p*totalAvailable;
    const ks=depletion<=readilyAvailable||totalAvailable===readilyAvailable
      ?1:clamp((totalAvailable-depletion)/(totalAvailable-readilyAvailable),0,1);
    const waterStress=ks<0.999;
    const actualEt=etc*ks;
    availableMm=clamp(availableMm+Math.max(0,day.rain)-actualEt,0,totalAvailable);
    timeline.push({...day,availableMm,capacityMm,ks,waterStress,kc,etc,actualEt,cornGdd});
  }
  const latest=timeline.at(-1);
  if(!latest)return null;
  return {
    availableMm:latest.availableMm,
    capacityMm,
    availableFraction:capacityMm?latest.availableMm/capacityMm:0,
    moisturePercent:wiltingPoint+latest.availableMm/3,
    fieldCapacity,
    wiltingPoint,
    timeline
  };
}

export function findHerbicideWindows(weather,cornStages,weeds,settings,sowingDate,reviewDate,waterTimeline){
  const soilByDate=new Map((waterTimeline||[]).map(day=>[day.date,day]));
  const weedGdd=new Map(weeds.map(weed=>[weed.id,0]));
  let cornGdd=0;
  const eligible=[];
  const daily=[];
  for(const day of [...weather].sort((a,b)=>a.date.localeCompare(b.date))){
    if(day.date<settings.seasonStart||day.date>reviewDate)continue;
    for(const weed of weeds){
      weedGdd.set(weed.id,weedGdd.get(weed.id)+Math.max(0,day.temperature-weed.baseTemperature));
    }
    let cornStage=null;
    if(day.date>=sowingDate){
      cornGdd+=Math.max(0,day.temperature-10);
      cornStage=stageAtGdd(cornGdd,cornStages);
    }
    const weedStages=weeds.map(weed=>{
      const accumulated=weedGdd.get(weed.id);
      let bbch=0;
      for(let index=0;index<weed.gddThresholds.length;index++){
        if(weed.gddThresholds[index]<=accumulated)bbch=index;
        else break;
      }
      return {...weed,gdd:accumulated,bbch};
    });
    const soil=soilByDate.get(day.date);
    const reasons=[];
    if(!cornStage||cornStage.bbch>settings.cornBbchMax)reasons.push('cornStage');
    if(weedStages.some(weed=>weed.bbch<settings.weedBbchMin||weed.bbch>settings.weedBbchMax))reasons.push('weedStage');
    if(!Number.isFinite(day.windMean)||day.windMean>settings.windMeanMax)reasons.push('wind');
    if(!Number.isFinite(day.rain)||day.rain>=settings.rainMaxExclusive)reasons.push('rain');
    if(!Number.isFinite(day.temperature)||day.temperature<settings.meanTempMin||day.temperature>settings.meanTempMax)reasons.push('meanTemperature');
    if(!Number.isFinite(day.temperatureMin)||day.temperatureMin<settings.minTempMin)reasons.push('minimumTemperature');
    if(!Number.isFinite(day.temperatureMax)||day.temperatureMax>settings.maxTempMax)reasons.push('maximumTemperature');
    if(!soil||soil.waterStress)reasons.push('waterStress');
    const record={date:day.date,cornStage,weedStages,weather:day,waterStress:soil?.waterStress??null,eligible:reasons.length===0,reasons};
    daily.push(record);
    if(record.eligible)eligible.push(record);
  }
  return {eligible,daily};
}

export function parseCoordinates(value) {
  const match=String(value).trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if(!match)return null;
  const latitude=Number(match[1]);
  const longitude=Number(match[2]);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)
    ||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
  return {latitude,longitude};
}
