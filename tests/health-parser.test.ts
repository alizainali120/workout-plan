import {expect,it} from 'vitest';
import {parseHealthExport} from '../lib/health/parse';
const envelope=(metrics:unknown[])=>({data:{metrics}});
it('parses documented disaggregated quantities with offsets and explicit conversions',()=>{
 const result=parseHealthExport(envelope([{name:'body_mass',units:'kg',data:[{date:'2026-03-08 01:59:00 -0600',qty:100,source:'VeSync'},{date:'2026-03-08 03:01:00 -0500',qty:101,source:'VeSync'}]},{name:'body_fat_percentage',units:'%',data:[{date:'2026-03-08 03:01:00 -0500',qty:20}]}]),{timezone:'America/Chicago',mode:'samples'});
 expect(result.errors).toEqual([]);expect(result.readings[0].value).toBeCloseTo(220.4623);expect(result.readings.map(r=>r.localDate)).toEqual(['2026-03-08','2026-03-08','2026-03-08']);expect(result.readings[0].originalTimestamp).toContain('-0600');
});
it('never sums duplicate step sources or counts time in bed as sleep',()=>{
 const result=parseHealthExport(envelope([{name:'step_count',units:'count',data:[{date:'2026-11-01 00:00:00 -0500',qty:5000,source:'A'},{date:'2026-11-01 00:00:00 -0500',qty:6000,source:'B'}]},{name:'sleep_analysis',units:'hr',data:[{date:'2026-11-01 00:00:00 -0500',totalSleep:7,inBed:9}]}]),{timezone:'America/Chicago',mode:'daily'});
 expect(result.readings.map(r=>r.value)).toEqual([5000,7]);expect(result.errors).toContain('duplicate_daily_summary');
});
it('rejects bad envelopes, units, offsetless times and missing total sleep',()=>{
 expect(()=>parseHealthExport({},{timezone:'America/Chicago',mode:'daily'})).toThrow('invalid_envelope');
 const result=parseHealthExport(envelope([{name:'sleep_analysis',units:'hr',data:[{date:'2026-01-01 00:00:00 -0600',inBed:8}]},{name:'step_count',units:'count',data:[{date:'2026-01-01 00:00:00',qty:100},{date:'2026-02-30 00:00:00 -0600',qty:100}]}]),{timezone:'America/Chicago',mode:'daily'});expect(result.readings).toHaveLength(0);expect(result.errors).toHaveLength(3);
});
