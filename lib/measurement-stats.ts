export type WeightReading = { date:string; metric:string; value:number };
/** The seven calendar days ending on today, with each recorded day weighted equally. */
export function rollingWeightAverage(readings:WeightReading[], today:string) {
 const lastDay=new Date(`${today}T12:00:00Z`).getTime(); const daily=new Map<string,number[]>();
 for (const r of readings) {
  const days=(lastDay-new Date(`${r.date}T12:00:00Z`).getTime())/86400000;
  if(r.metric==='Weight' && Number.isFinite(r.value) && days>=0 && days<7) {
   const values=daily.get(r.date)||[]; values.push(r.value); daily.set(r.date,values);
  }
 }
 const averages=[...daily.values()].map(values=>values.reduce((a,b)=>a+b,0)/values.length);
 return averages.length ? {value:averages.reduce((a,b)=>a+b,0)/averages.length,days:averages.length} : null;
}
