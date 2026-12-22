import { describe, expect, it } from 'vitest';
import { EXERCISES, PROGRAM_DAYS, PROGRAM_EXERCISES } from '@/lib/program/data';
import { finishersFor, isLiftDay, pendingChanges, programWeek, slotsFor } from '@/lib/program/schedule';
import type { Program } from '@/lib/program/types';

const program: Program = { exercises: Object.fromEntries(EXERCISES.map((e) => [e.id, e])), days: PROGRAM_DAYS, programExercises: PROGRAM_EXERCISES };
const base = { delayed_swaps: [] as string[], low_recovery_mode: false };
const ids = (weekday: number, week: number, s = base) => slotsFor(program, weekday, week, s).map((x) => x.exercise_id);

describe('program weeks', () => {
  it('week 1 is the partial week of Wed Dec 16, weeks run Monday to Sunday', () => {
    expect(programWeek('2026-12-16', '2026-12-16')).toBe(1);
    expect(programWeek('2026-12-20', '2026-12-16')).toBe(1);
    expect(programWeek('2026-12-21', '2026-12-16')).toBe(2);
    expect(programWeek('2027-01-04', '2026-12-16')).toBe(4);
    expect(programWeek('2026-12-15', '2026-12-16')).toBe(1); // same Monday-week
    expect(programWeek('2026-12-13', '2026-12-16')).toBe(0);
  });
});

describe('scheduled swaps', () => {
  it('good morning weeks 1–2, Romanian deadlift from week 3', () => {
    const yes = { ...base, delayed_swaps: ['ok:rdl', 'ok:hip-thrust'] };
    expect(ids(5, 2, yes)[0]).toBe('good-morning');
    expect(ids(5, 3, yes)[0]).toBe('romanian-deadlift');
  });
  it('glute bridge until week 6, hip thrust from week 7', () => {
    const yes = { ...base, delayed_swaps: ['ok:rdl', 'ok:hip-thrust'] };
    expect(ids(5, 6, yes)[2]).toBe('glute-bridge');
    expect(ids(5, 7, yes)[2]).toBe('hip-thrust');
  });
  it('keeps the old exercise until you accept the new one', () => {
    expect(ids(5, 4, { ...base, delayed_swaps: [] })[0]).toBe('good-morning');
    expect(ids(5, 4, { ...base, delayed_swaps: ['ok:rdl'] })[0]).toBe('romanian-deadlift');
    expect(ids(5, 2, { ...base, delayed_swaps: ['ok:rdl'] })[0]).toBe('good-morning');
  });
  it('always one exercise per Friday slot', () => {
    for (const week of [1, 2, 3, 6, 7, 10]) expect(ids(5, week)).toHaveLength(4);
  });
  it('asks about each new lift from its week until answered', () => {
    expect(pendingChanges(2, []).map((c) => c.key)).toEqual([]);
    expect(pendingChanges(3, []).map((c) => c.key)).toEqual(['rdl']);
    expect(pendingChanges(5, ['later:rdl:5']).map((c) => c.key)).toEqual([]);
    expect(pendingChanges(7, ['ok:rdl']).map((c) => c.key)).toEqual(['hip-thrust']);
  });
});

describe('program content', () => {
  it('matches the plan', () => {
    expect(ids(1, 1)).toEqual(['bench-press', 'incline-press', 'shoulder-press', 'lateral-raise', 'seated-cable-row']);
    expect(ids(2, 1)).toEqual(['squat', 'leg-press', 'seated-leg-curl', 'seated-calf-raise']);
    expect(ids(4, 1)).toEqual(['lat-pulldown', 'one-arm-db-row', 'reverse-fly', 'ez-bar-curl', 'hammer-curl']);
    expect(ids(6, 1)).toEqual(['standing-chest-press', 'lateral-raise', 'overhead-triceps-extension', 'preacher-curl']);
    expect(ids(3, 1)).toEqual([]);
  });
  it('tracks exactly the four lifts', () => {
    expect(EXERCISES.filter((e) => e.is_tracked).map((e) => e.id).sort()).toEqual(['bench-press', 'good-morning', 'lat-pulldown', 'romanian-deadlift', 'squat']);
  });
  it('every alternate exists', () => {
    for (const e of EXERCISES) for (const alt of e.default_alt_ids) expect(program.exercises[alt], `${e.id} → ${alt}`).toBeDefined();
  });
  it('uses 2.5 lb steps for raises, reverse fly, curls and dumbbells', () => {
    for (const id of ['lateral-raise', 'reverse-fly', 'ez-bar-curl', 'hammer-curl', 'preacher-curl', 'db-curl']) expect(program.exercises[id].increment_lb).toBe(2.5);
    for (const id of ['bench-press', 'squat', 'leg-press', 'lat-pulldown']) expect(program.exercises[id].increment_lb).toBe(5);
  });
});

describe('travel mode', () => {
  const travel = { ...base, low_recovery_mode: true };
  it('keeps all five lift days and full sets', () => {
    expect([1, 2, 3, 4, 5, 6, 7].filter((d) => isLiftDay(program, d))).toEqual([1, 2, 4, 5, 6]);
    expect(slotsFor(program, 1, 3, travel).map((s) => s.sets)).toEqual(slotsFor(program, 1, 3, base).map((s) => s.sets));
  });
  it('uses only dumbbell and bodyweight exercises', () => {
    for (const d of [1, 2, 4, 5, 6]) {
      for (const w of [1, 3, 7]) {
        for (const slot of slotsFor(program, d, w, travel)) {
          expect(['dumbbell', 'bodyweight'], `${slot.id} → ${slot.exercise_id}`).toContain(program.exercises[slot.exercise_id].equipment);
        }
      }
    }
  });
  it('keeps the slot ids so sets and reps stay the same', () => {
    expect(slotsFor(program, 2, 3, travel).map((s) => s.id)).toEqual(slotsFor(program, 2, 3, base).map((s) => s.id));
    expect(slotsFor(program, 2, 3, travel)[0].exercise_id).toBe('goblet-squat');
  });
  it('offers equipment-free HIIT and walks', () => {
    const thu = PROGRAM_DAYS.find((d) => d.weekday === 4)!;
    const items = finishersFor(thu, 3, true);
    expect(items.map((i) => i.id)).toEqual(['hiit', 'walk']);
    expect(items[0].detail).toContain('jumping jacks');
  });
});

describe('incline walk', () => {
  it('keeps leg-day walks easy and has no week-based incline rule', () => {
    const mon = PROGRAM_DAYS.find((d) => d.weekday === 1)!;
    const tue = PROGRAM_DAYS.find((d) => d.weekday === 2)!;
    expect(finishersFor(mon, 1, false)[0]).toMatchObject({ kind: 'walk', easy: false });
    expect(finishersFor(mon, 1, false)[0].detail).toBe(finishersFor(mon, 5, false)[0].detail);
    expect(finishersFor(tue, 1, false)[0]).toMatchObject({ kind: 'walk', easy: true });
  });
});

describe('power and core workout', () => {
  it('lists the trainer session in order, outside the gym rotation', () => {
    expect(ids(10, 1)).toEqual([
      'med-ball-rotational-throw', 'med-ball-slam', 'db-push-press', 'pull-up',
      'negative-pull-up', 'low-cable-crossover', 'cable-woodchop', 'rotational-back-extension',
    ]);
    expect(isLiftDay(program, 10)).toBe(true);
  });
  it('has a drawing on disk, a demo video and a substitute for every exercise', async () => {
    const { existsSync } = await import('node:fs');
    const { EXERCISE_GUIDES } = await import('@/lib/program/guides');
    for (const id of ids(10, 1)) {
      const g = EXERCISE_GUIDES[id];
      expect(program.exercises[id], id).toBeDefined();
      expect(existsSync(`public${g.image}`), id).toBe(true);
      expect(g.video?.url, id).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=/);
      expect(g.instead, id).toBeTruthy();
    }
  });
});
