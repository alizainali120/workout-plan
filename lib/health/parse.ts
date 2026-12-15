/** Parsing only. No endpoint or persistence is wired to this module. */
export type HealthReading = { metric:'weight'|'body_fat'|'steps'|'sleep'; observedAt:string; localDate:string; originalTimestamp:string; source:string|null; sourceId:string|null; originalUnit:string; unit:'lb'|'%'|'count'|'hr'; value:number; identity:string; kind:'sample'|'daily' };
export type HealthParseResult={readings:HealthReading[];skipped:number;errors:string[]};
type JsonObject=Record<string,unknown>;
const object=(value:unknown):value is JsonObject=>!!value&&typeof value==='object'&&!Array.isArray(value);
function timestamp(raw:unknown,timezone:string):{iso:string;date:string;original:string}|null {
 if(typeof raw!=='string') return null;
 const match=/^(\d{4})-(\d{2})-(\d{2})(?:T| )(\d{2}):(\d{2}):(\d{2})(\.\d+)?\s*(Z|([+-])(\d{2}):?(\d{2}))$/.exec(raw);
 if(!match)return null;
 const [,year,month,day,hour,minute,second,fraction='',zone,sign,offsetHour,offsetMinute]=match;
 const parts=[year,month,day,hour,minute,second].map(Number);const [y,m,d,h,min,sec]=parts;
 const calendar=new Date(Date.UTC(y,m-1,d));
 if(y<1900||calendar.getUTCFullYear()!==y||calendar.getUTCMonth()!==m-1||calendar.getUTCDate()!==d||h>23||min>59||sec>59||(zone!=='Z'&&(Number(offsetHour)>23||Number(offsetMinute)>59)))return null;
 const normalized=`${year}-${month}-${day}T${hour}:${minute}:${second}${fraction}${zone==='Z'?'Z':`${sign}${offsetHour}:${offsetMinute}`}`;
 const date=new Date(normalized);if(Number.isNaN(date.getTime()))return null;
 return {iso:date.toISOString(),date:new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:timezone}).format(date),original:raw};
}
/** Requires declared export settings: disaggregated samples or daily summaries. */
export function parseHealthExport(input:unknown,settings:{timezone:string;mode:'samples'|'daily'}):HealthParseResult {
 try{new Intl.DateTimeFormat('en',{timeZone:settings.timezone})}catch{throw new Error('invalid_timezone')}
 if(!object(input)||!object(input.data)||!Array.isArray(input.data.metrics))throw new Error('invalid_envelope');
 const readings:HealthReading[]=[],errors:string[]=[];let skipped=0;const dailySeen=new Set<string>();
 for(const metric of input.data.metrics){
  if(!object(metric)||typeof metric.name!=='string'||typeof metric.units!=='string'||!Array.isArray(metric.data)){errors.push('invalid_metric');continue}
  const name=metric.name;const supported=settings.mode==='samples'?['body_mass','body_fat_percentage']:['step_count','sleep_analysis'];
  if(!supported.includes(name)){skipped+=metric.data.length;continue}
  for(const item of metric.data){
   if(!object(item)){errors.push('invalid_point');continue}
   const date=timestamp(item.date,settings.timezone);const qty=name==='sleep_analysis'?item.totalSleep:item.qty;
   if(!date||typeof qty!=='number'||!Number.isFinite(qty)||qty<0){errors.push('invalid_point');continue}
   const source=typeof item.source==='string'&&item.source.trim()?item.source.trim():null;const units=metric.units.trim().toLowerCase();let value=qty;let unit:HealthReading['unit'];let kind:HealthReading['metric'];
   if(name==='body_mass'){kind='weight';unit='lb';if(units==='kg')value=qty*2.20462262185;else if(!['lb','lbs'].includes(units)){errors.push('unsupported_unit');continue}}
   else if(name==='body_fat_percentage'){kind='body_fat';unit='%';if(units!=='%'||qty>100){errors.push('unsupported_unit_or_value');continue}}
   else if(name==='step_count'){kind='steps';unit='count';if(units!=='count'||!Number.isInteger(qty)){errors.push('unsupported_unit_or_value');continue}}
   else {kind='sleep';unit='hr';if(!['hr','h'].includes(units)||qty>24){errors.push('unsupported_unit_or_value');continue}}
   // Summary identity is metric/day, never source: overlapping device totals must not be added.
   const dayKey=JSON.stringify([kind,date.date]);if(settings.mode==='daily'&&dailySeen.has(dayKey)){errors.push('duplicate_daily_summary');continue}dailySeen.add(dayKey);
   const sourceId=typeof item.id==='string'&&item.id.trim()?item.id.trim():null;
   const identity=settings.mode==='daily'?dayKey:sourceId?JSON.stringify([kind,'id',sourceId]):JSON.stringify([kind,date.iso,source||'',value.toFixed(6)]);
   readings.push({metric:kind,observedAt:date.iso,localDate:date.date,originalTimestamp:date.original,source,sourceId,originalUnit:metric.units,unit,value,identity,kind:settings.mode==='daily'?'daily':'sample'});
  }
 }
 return {readings,skipped,errors};
}
