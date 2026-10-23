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
