import { describe, expect, it } from 'vitest';
import type { AppData, SessionRecord } from '@/lib/data/types';
import { offPlan, walkAdvice } from '@/lib/cardio';
import { frequentExtras, recommend, upcoming } from '@/lib/rotation';

const session = (date: string, day: number, finished = true): SessionRecord => ({
  id: `${date}-${day}`, date, program_day_id: day, program_week: 1, started_at: `${date}T12:00:00Z`,
  finished_at: finished ? `${date}T13:00:00Z` : null, is_trainer_session: false, low_recovery: false, notes: '', checklist: {}, updated_at: '',
});
const data = (sessions: SessionRecord[]) => ({ sessions, sets: [] }) as unknown as AppData;

describe('rotation', () => {
  it('starts with Upper A and follows the last gym workout, not the weekday', () => {
    expect(recommend(data([]), '2026-12-16')).toBe(1);
    expect(recommend(data([session('2026-12-10', 4)]), '2026-12-16')).toBe(5);
    expect(recommend(data([session('2026-12-10', 6)]), '2026-12-16')).toBe(1);
  });
  it('picking another workout moves the rest along', () => {
    expect(upcoming(data([]), '2026-12-16', 5)).toEqual([6, 1, 2]);
    // Home, run and rest days do not move the gym rotation.
    expect(upcoming(data([session('2026-12-14', 2)]), '2026-12-16', 8)).toEqual([4, 5, 6]);
  });
  it('ignores empty unfinished sessions', () => {
    expect(recommend(data([session('2026-12-15', 2, false)]), '2026-12-16')).toBe(1);
  });
  it('suggests rest after three training days in a row', () => {
    const s = [session('2026-12-13', 1), session('2026-12-14', 2), session('2026-12-15', 8)];
    expect(recommend(data(s), '2026-12-16')).toBe(7);
    expect(recommend(data(s.slice(1)), '2026-12-16')).toBe(4);
  });
  it('power and core counts as a training day but does not move the rotation', () => {
    const s = [session('2026-12-13', 1), session('2026-12-14', 10), session('2026-12-15', 2)];
    expect(recommend(data(s), '2026-12-16')).toBe(7);
    expect(recommend(data(s.slice(1)), '2026-12-16')).toBe(4);
  });
  it('caps training at 5 days in any 7', () => {
    const s = ['2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14', '2026-12-15'].map((d, i) => session(d, [1, 2, 4, 5, 6][i]));
    // Only two in a row, but five in the last six days.
    expect(recommend(data(s.filter((x) => x.date !== '2026-12-13')), '2026-12-16')).toBe(1);
    expect(recommend(data([...s.slice(0, 2), session('2026-12-12', 8), ...s.slice(3)]), '2026-12-16')).toBe(7);
  });
  it('lists the exercises you add most often first', () => {
    const d = {
      sessions: [],
      sets: [
        { session_id: 'a', program_exercise_id: 'extra-dip', performed_exercise_id: 'dip' },
        { session_id: 'a', program_exercise_id: 'extra-dip', performed_exercise_id: 'dip' },
        { session_id: 'b', program_exercise_id: 'extra-dip', performed_exercise_id: 'dip' },
        { session_id: 'b', program_exercise_id: 'extra-face-pull', performed_exercise_id: 'face-pull' },
        { session_id: 'b', program_exercise_id: 'bench', performed_exercise_id: 'bench-press' },
      ],
    } as unknown as AppData;
    expect(frequentExtras(d)).toEqual(['dip', 'face-pull']);
  });
});

describe('cardio', () => {
  it('flags a very steep walk and steers the next one back', () => {
    const steep = { kind: 'walk', minutes: 15, incline: 15, mph: 3.5 } as const;
    expect(offPlan(steep)).toMatch(/steeper/);
    expect(offPlan({ kind: 'walk', minutes: 15, incline: 10, mph: 3.0 })).toBeNull();
    expect(walkAdvice([steep])).toMatchObject({ warn: true, target: { incline: 10, mph: 3 } });
  });
  it('builds on your last walk: incline first, then speed', () => {
    expect(walkAdvice([]).target).toEqual({ incline: 7, mph: 3 });
    const w = (incline: number, mph: number, feel?: 'easy' | 'right' | 'hard') => ({ kind: 'walk' as const, incline, mph, feel });
    // One walk at a setting: repeat it. Two that were not hard: go up.
    expect(walkAdvice([w(8, 3)]).target).toEqual({ incline: 8, mph: 3 });
    expect(walkAdvice([w(8, 3), w(8, 3)]).target).toEqual({ incline: 9, mph: 3 });
    expect(walkAdvice([w(12, 3.2), w(12, 3.2, 'easy')]).target).toEqual({ incline: 12, mph: 3.3 });
  });
  it('holds after a walk that felt hard', () => {
    const w = (feel?: 'hard') => ({ kind: 'walk' as const, incline: 9, mph: 3, feel });
    expect(walkAdvice([w('hard'), w()]).target).toEqual({ incline: 9, mph: 3 });
    expect(walkAdvice([w(), w('hard')]).target).toEqual({ incline: 9, mph: 3 });
  });
});
