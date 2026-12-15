import {expect,it} from 'vitest';
import {rollingWeightAverage} from '../lib/measurement-stats';
it('averages each recorded day equally and excludes unrecorded and out-of-range days',()=>{
 const readings=[{date:'2026-03-07',metric:'Weight',value:100},{date:'2026-03-07',metric:'Weight',value:120},{date:'2026-03-08',metric:'Weight',value:130},{date:'2026-03-01',metric:'Weight',value:20},{date:'2026-03-08',metric:'Body Fat',value:20}];
 expect(rollingWeightAverage(readings,'2026-03-08')).toEqual({value:120,days:2});
 expect(rollingWeightAverage([],'2026-03-08')).toBeNull();
});
