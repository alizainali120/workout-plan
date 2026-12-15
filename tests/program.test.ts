import { describe,it,expect } from 'vitest';
import { program,recovery,progression,dateKey } from '../lib/program';
describe('program',()=>{it('has four lifting and three recovery days',()=>{expect(Object.keys(program)).toEqual(['Monday','Tuesday','Thursday','Saturday']);expect(Object.keys(recovery)).toHaveLength(3)});it('requires every set and effort for progression',()=>{expect(progression([8,8,7],[2,2,2],8,3,true)).toMatch(/Repeat/);expect(progression([8,8,8],[2,2,2],8,3,true)).toMatch(/increase/);expect(progression([8,8,8],[2,null,2],8,3,true)).toMatch(/Repeat/)});it('uses Chicago local dates across daylight saving',()=>{expect(dateKey(new Date('2026-03-08T05:30:00Z'))).toBe('2026-03-07');expect(dateKey(new Date('2026-03-08T08:30:00Z'))).toBe('2026-03-08')})});

import { weekStart, sameWeek } from '../lib/program';
it('groups local dates into Monday-based weeks across DST',()=>{expect(weekStart('2026-03-08')).toBe('2026-03-02');expect(sameWeek('2026-03-08','2026-03-09')).toBe(false)});
it('keeps the prescribed exercise order and working set counts',()=>{
 expect(program.Monday.exercises.map(e=>[e.name,e.sets,e.range])).toEqual([['Flat bench press',3,'6–8'],['Lat pulldown',3,'8–12'],['Incline machine press',2,'8–12'],['Seated cable row',3,'8–12'],['Lateral raise',2,'12–20'],['EZ-bar curl',2,'8–12'],['Triceps pushdown',2,'10–15'],['Crunches',3,'10–15'],['Plank',2,'20–40 seconds']]);
 expect(program.Tuesday.exercises.map(e=>e.sets)).toEqual([3,2,3,3,3]);
 expect(program.Thursday.exercises.map(e=>e.sets)).toEqual([3,3,2,2,2,2,2]);
 expect(program.Saturday.exercises.map(e=>e.sets)).toEqual([3,3,2,3,2,3,2]);
});
