import { describe, expect, it } from 'vitest';
import { parseVesyncCsv } from '../lib/vesync';
describe('VeSync CSV preview',()=>{
 it('reads quoted Numbers dates, narrow spaces, units and missing values',()=>{
  const result=parseVesyncCsv('Time,Weight,Body Fat,Skeletal Muscles,Muscle Mass\n"12/12/2026, 12:43 PM",100\u202fkg,21.5%,--,120 lb');
  expect(result.errors).toEqual([]); expect(result.missing).toBe(1); expect(result.readings[0]).toMatchObject({date:'2026-12-12',timestamp:'2026-12-12T12:43:00',value:220.4623,unit:'lb'}); expect(result.readings.map(r=>r.metric)).toEqual(['Weight','Body Fat','Muscle Mass']);
 });
 it('finds replayed and repeated rows without merging different values',()=>{
  const csv='Time,Weight\n"12/12/2026, 12:43 PM",200 lb\n"12/12/2026, 12:43 PM",200 lb\n"12/12/2026, 12:43 PM",201 lb';
  const first=parseVesyncCsv(csv); expect(first.readings).toHaveLength(2); expect(first.duplicateCount).toBe(1);
  const replay=parseVesyncCsv(csv,new Set(first.readings.map(r=>r.key))); expect(replay.readings).toHaveLength(0);expect(replay.duplicateCount).toBe(3);
 });
 it('reports invalid dates and values instead of inferring zero',()=>{const result=parseVesyncCsv('Time,Weight,Body Fat\n"2/30/2026, 1:00 PM",200 lb,20%\n"3/8/2026, 2:30 AM",--,abc');expect(result.readings).toHaveLength(0);expect(result.errors).toHaveLength(2);expect(result.missing).toBe(1)});
 it('rejects malformed CSV and missing columns',()=>{expect(()=>parseVesyncCsv('Weight\n1')).toThrow(/Time/);expect(()=>parseVesyncCsv('Time,Weight\n"unterminated')).toThrow(/Unclosed/)});
});
