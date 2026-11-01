export function calculate(weather, stages, sowingDate, asOf) {
  let gdd = 0;
  const timeline = [];
  for (const day of [...weather].sort((a,b)=>a.date.localeCompare(b.date))) {
    if (day.date < sowingDate || day.date > asOf) continue;
    gdd += Math.max(0, day.temperature - 10);
    const stage = [...stages].reverse().find(s=>s.threshold<=gdd) || stages[0];
    timeline.push({...day,gdd,stage});
  }
  return {gdd,timeline,stage:timeline.at(-1)?.stage ?? null};
}

export function estimateCornSoilWater(weather, fieldCapacity, wiltingPoint, initialAvailableFraction) {
  if (!Number.isFinite(fieldCapacity) || !Number.isFinite(wiltingPoint)
    || fieldCapacity <= wiltingPoint || wiltingPoint < 0 || fieldCapacity > 100) return null;
  if (!Number.isFinite(initialAvailableFraction) || initialAvailableFraction < 0 || initialAvailableFraction > 1) return null;
  const capacity = (fieldCapacity - wiltingPoint) / 100 * 300;
  let available = capacity * initialAvailableFraction;
  let days = 0;
  for (const day of [...weather].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!Number.isFinite(day.rain) || !Number.isFinite(day.et0)) return null;
    const kc = cornCropCoefficient(days);
    available = Math.max(0, Math.min(capacity, available + Math.max(0, day.rain) - Math.max(0, day.et0) * kc));
    days += 1;
  }
  const fraction = capacity ? available / capacity : 0;
  return {
    availableMm: available,
    capacityMm: capacity,
    availableFraction: fraction,
    moisturePercent: wiltingPoint + (fieldCapacity - wiltingPoint) * fraction,
    fieldCapacity,
    wiltingPoint
  };
}

function cornCropCoefficient(day) {
  // FAO-56 typical grain maize stages: initial, development, mid-season, late season.
  if (day < 20) return 0.4;
  if (day < 55) return 0.4 + (0.8 - 0.4) * (day - 20) / 35;
  if (day < 95) return 1.15;
  if (day < 125) return 1.15 + (0.7 - 1.15) * (day - 95) / 30;
  return 0.7;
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
