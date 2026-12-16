const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function stageAtGdd(gdd,stages){
  return [...stages].reverse().find(stage=>stage.threshold<=gdd)||stages[0];
}

export function findPestScoutingAlerts(weather,pests,sowingDate,cornStages,today,planEnd){
  const alerts=[];
  for(const pest of pests){
    if(pest.baseTemperature==null||(pest.gddMonitoringStart==null&&pest.gddStart==null)||pest.gddEnd==null)continue;
    const base=Number(pest.baseTemperature);
    const gddStart=Number(pest.gddMonitoringStart??pest.gddStart);
    const gddEnd=Number(pest.gddEnd);
    if(!Number.isFinite(base)||!Number.isFinite(gddStart)||!Number.isFinite(gddEnd))continue;
    let pestGdd=0,cornGdd=0,activeDate=null,activeStage=null;
    for(const day of [...weather].sort((a,b)=>a.date.localeCompare(b.date))){
      if(day.date<sowingDate||day.date>planEnd)continue;
      pestGdd+=Math.max(0,day.temperature-base);
      cornGdd+=Math.max(0,day.temperature-10);
      const stage=stageAtGdd(cornGdd,cornStages);
      const cropStageOk=stage.bbch>=Number(pest.cornBbchMin)&&stage.bbch<=Number(pest.cornBbchMax);
      if(day.date>=today&&pestGdd>=gddStart&&pestGdd<=gddEnd&&cropStageOk){activeDate=day.date;activeStage=stage;break;}
    }
    if(activeDate)alerts.push({...pest,date:activeDate,cornStage:activeStage,pestGdd});
  }
  return alerts.sort((a,b)=>a.date.localeCompare(b.date));
}

export function findDiseaseRiskAlerts(weather,diseases,cornTimeline,today,planEnd){
  const stageByDate=new Map(cornTimeline.map(day=>[day.date,day.stage]));
  const alerts=[];
  for(const disease of diseases){
    if(!Number.isFinite(Number(disease.riskYellow))||!Number.isFinite(Number(disease.riskRed)))continue;
    const candidates=[];
    for(const day of weather){
      if(day.date<today||day.date>planEnd)continue;
      const stage=stageByDate.get(day.date);
      if(!stage||!Number.isFinite(day.relativeHumidity))continue;
      const min=Number(disease.temperatureMin),max=Number(disease.temperatureMax),rhMin=Number(disease.humidityMin);
      if(!(max>min)||stage.bbch<Number(disease.bbchStart)||stage.bbch>Number(disease.bbchEnd))continue;
      const midpoint=(min+max)/2;
      const temperatureFactor=day.temperature<min||day.temperature>max?0:day.temperature<=midpoint
        ?(day.temperature-min)/(midpoint-min):(max-day.temperature)/(max-midpoint);
      const humidityFraction=day.relativeHumidity/100;
      const humidityFactor=humidityFraction<rhMin?0:Math.min(1,(humidityFraction-rhMin)/(1-rhMin));
      const phaseFactor=stage.bbch===Number(disease.bbchOptimum)?1:0.5;
      const risk=Math.round(phaseFactor*temperatureFactor*humidityFactor*100)/100;
      if(risk>=Number(disease.riskYellow))candidates.push({date:day.date,stage,risk,level:risk>=Number(disease.riskRed)?'high':'medium'});
    }
    if(candidates.length){
      const first=candidates[0];
      const peak=candidates.reduce((best,item)=>item.risk>best.risk?item:best,first);
      alerts.push({...disease,...first,peakRisk:peak.risk,peakDate:peak.date});
    }
  }
  return alerts.sort((a,b)=>b.risk-a.risk);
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

export function estimateSowingWaterReserve(weather,sowingDate,initialStorageMm=120,capacityMm=120){
  if(!Number.isFinite(initialStorageMm)||!Number.isFinite(capacityMm)||capacityMm<=0)return null;
  let availableMm=clamp(initialStorageMm,0,capacityMm),cornGdd=0;
  const timeline=[];
  for(const day of [...(weather||[])].sort((a,b)=>a.date.localeCompare(b.date))){
    if(!Number.isFinite(day.rain)||!Number.isFinite(day.et0)||!Number.isFinite(day.temperature))return null;
    if(day.date>=sowingDate)cornGdd+=Math.max(0,day.temperature-10);
    const kc=day.date>=sowingDate?cornCropCoefficient(cornGdd):0;
    const etc=Math.max(0,day.et0)*kc;
    availableMm=clamp(availableMm+Math.max(0,day.rain)-etc,0,capacityMm);
    timeline.push({...day,availableMm,capacityMm,kc,etc,cornGdd});
  }
  return timeline.length?{timeline,capacityMm,initialStorageMm}:null;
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

export function recommendCornSowingDate(weather,waterTimeline,minimumDate,settings={}){
  const soilTemperatureThreshold=settings.soilTemperatureThreshold??11;
  const airToSoilDelta=settings.airToSoilDelta??1;
  const consecutiveDays=settings.consecutiveDays??3;
  const minimumAvailableWaterMm=settings.minimumAvailableWaterMm??40;
  const waterByDate=new Map((waterTimeline||[]).map(day=>[day.date,day.availableMm]));
  let warmDays=0;
  for(const day of [...(weather||[])].sort((a,b)=>a.date.localeCompare(b.date))){
    if(day.date<minimumDate)continue;
    const soilTemperature=Number.isFinite(day.temperature)?day.temperature-airToSoilDelta:null;
    const temperatureOk=Number.isFinite(soilTemperature)&&soilTemperature>=soilTemperatureThreshold
      &&Number.isFinite(day.temperatureMin)&&day.temperatureMin>=0;
    warmDays=temperatureOk?warmDays+1:0;
    const availableWater=waterByDate.get(day.date);
    if(warmDays>=consecutiveDays&&Number.isFinite(availableWater)&&availableWater>=minimumAvailableWaterMm)return day.date;
  }
  return null;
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
