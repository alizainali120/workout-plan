/** Local VeSync / Apple Numbers CSV parsing. Values retain the source wall time. */
export const metrics = {
  Weight: { unit: 'lb', kind: 'mass' },
  'Body Fat': { unit: '%', kind: 'percent' },
  'Skeletal Muscles': { unit: '%', kind: 'percent' },
  'Muscle Mass': { unit: 'lb', kind: 'mass' },
  'Body Water': { unit: '%', kind: 'percent' },
  'Bone Mass': { unit: 'lb', kind: 'mass' },
  BMI: { unit: 'index', kind: 'number' },
} as const;
export type Metric = keyof typeof metrics;
export type CsvReading = { timestamp: string; date: string; metric: Metric; value: number; unit: string; source: 'VeSync CSV'; originalUnit:string; key: string };
export type CsvPreview = { columns: string[]; supported: Metric[]; readings: CsvReading[]; missing: number; errors: string[]; duplicateCount: number };

function parseRows(input: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false; let closed = false;
  const text = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') { quoted = false; closed = true; }
      else cell += ch;
    } else if (ch === '"' && !cell && !closed) quoted = true;
    else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(cell); cell = ''; closed = false;
      if (ch !== ',') { if (ch === '\r' && text[i + 1] === '\n') i++; if (row.some(x => x.trim())) rows.push(row); row = []; }
    } else { if (closed && !/\s/.test(ch)) throw new Error('Unexpected text after a quoted field.'); if (!closed) cell += ch; }
  }
  if (quoted) throw new Error('Unclosed quoted field.');
  if (cell || row.length) { row.push(cell); if (row.some(x => x.trim())) rows.push(row); }
  return rows;
}

function parseDate(value: string): {timestamp: string; date: string} | null {
 const m = value.replace(/[\u00a0\u202f]/g,' ').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)$/i);
 if (!m) return null;
 const [,month,day,year,hour,minute,second='00',period] = m;
 const mm=Number(month), dd=Number(day), yyyy=Number(year), hh=Number(hour), min=Number(minute), ss=Number(second);
 const d=new Date(Date.UTC(yyyy,mm-1,dd));
 if (d.getUTCFullYear()!==yyyy || d.getUTCMonth()!==mm-1 || d.getUTCDate()!==dd || hh<1 || hh>12 || min>59 || ss>59) return null;
 const date=`${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
 const hours=(hh%12)+(period.toLowerCase()==='pm'?12:0);
 return {date,timestamp:`${date}T${String(hours).padStart(2,'0')}:${minute}:${second}`};
}
function parseValue(raw: string, kind: 'mass' | 'percent' | 'number'): number | null | 'invalid' {
 const value=raw.replace(/[\u00a0\u202f]/g,' ').trim();
 if (!value || value==='--' || value==='—') return null;
 const m=value.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(lb|lbs|kg|%)?$/i);
 if (!m) return 'invalid';
 const n=Number(m[1]); const suffix=(m[2]||'').toLowerCase();
 if (!Number.isFinite(n) || n<0 || (kind==='percent' && (n>100 || (suffix!=='' && suffix!=='%'))) || (kind==='mass' && suffix==='%' ) || (kind==='number' && suffix)) return 'invalid';
 return kind==='mass' && suffix==='kg' ? Math.round(n*2.20462262185*10000)/10000 : n;
}
export function parseVesyncCsv(input: string, existingKeys: ReadonlySet<string> = new Set()): CsvPreview {
 const rows=parseRows(input); if (!rows.length) throw new Error('The CSV is empty.');
 const columns=rows[0].map(c=>c.replace(/[\u00a0\u202f]/g,' ').trim());
 if (new Set(columns).size!==columns.length) throw new Error('The CSV contains duplicate column names.');
 const timeIndex=columns.indexOf('Time'); if (timeIndex<0) throw new Error('A Time column is required.');
 const supported=columns.filter((name):name is Metric=>Object.hasOwn(metrics,name));
 if (!supported.length) throw new Error('No supported measurement columns were found.');
 const readings:CsvReading[]=[]; const errors:string[]=[]; const keys=new Set(existingKeys); let duplicateCount=0,missing=0;
 rows.slice(1).forEach((row,index)=>{
  if (row.length!==columns.length) {errors.push(`Row ${index+2}: expected ${columns.length} columns, found ${row.length}.`);return;}
  const date=parseDate(row[timeIndex]); if (!date) {errors.push(`Row ${index+2}: invalid Time; expected M/D/YYYY, h:mm AM/PM.`);return;}
  for (const metric of supported) {
   const value=parseValue(row[columns.indexOf(metric)],metrics[metric].kind);
   if(value===null){missing++;continue} if(value==='invalid'){errors.push(`Row ${index+2}: invalid ${metric}.`);continue}
   const key=`vesync|${date.timestamp}|${metric}|${value}`;
   if(keys.has(key)){duplicateCount++;continue} keys.add(key);
   const raw=row[columns.indexOf(metric)].replace(/[\u00a0\u202f]/g,' ').trim();const suffix=raw.match(/(kg|lbs?|%)$/i)?.[1]?.toLowerCase();
   readings.push({...date,metric,value,unit:metrics[metric].unit,source:'VeSync CSV',originalUnit:suffix||metrics[metric].unit,key});
  }
 });
 return {columns,supported,readings,missing,errors,duplicateCount};
}
