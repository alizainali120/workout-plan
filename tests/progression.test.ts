import { describe, expect, it } from 'vitest';
import { perSideFromTotal, suggest, totalFromPerSide, type PastSession } from '@/lib/progression';

const bench = { sets: 4, rep_min: 8, rep_max: 10, increment_lb: 5 };
const lateral = { sets: 3, rep_min: 12, rep_max: 15, increment_lb: 2.5 };
const s = (date: string, weight: number, reps: number[], form = true): PastSession => ({
  date, sets: reps.map((r) => ({ weight_lb: weight, reps: r, form_ok: form })),
});

describe('double progression', () => {
  it('adds 5 lb and resets reps when every set hits the top with good form', () => {
    const r = suggest([s('2027-01-04', 135, [10, 10, 10, 10])], bench, 115);
    expect(r).toMatchObject({ kind: 'increase', weight_lb: 140, reps: 8 });
  });

  it('uses 2.5 lb steps for raises and curls', () => {
    expect(suggest([s('d', 12.5, [15, 15, 15])], lateral, 10)).toMatchObject({ kind: 'increase', weight_lb: 15, reps: 12 });
  });

  it('holds when one set misses the top of the range', () => {
    expect(suggest([s('d', 135, [10, 10, 10, 9])], bench, null)).toMatchObject({ kind: 'hold', weight_lb: 135 });
  });

  it('holds when form was flagged even if reps hit the top', () => {
    const r = suggest([s('d', 135, [10, 10, 10, 10], false)], bench, null);
    expect(r.kind).toBe('hold');
    expect(r.weight_lb).toBe(135);
  });

  it('does not increase on an incomplete session', () => {
    expect(suggest([s('d', 135, [10, 10])], bench, null).kind).toBe('hold');
  });

  it('suggests a 5–10% drop when reps fall two sessions in a row at the same load', () => {
    const r = suggest([s('3', 135, [8, 8, 7, 6]), s('2', 135, [9, 9, 8, 8]), s('1', 135, [10, 10, 9, 9])], bench, null);
    expect(r.kind).toBe('decrease');
    expect(r.weight_lb).toBeGreaterThanOrEqual(135 * 0.9);
    expect(r.weight_lb).toBeLessThanOrEqual(135 * 0.95);
    expect(r.weight_lb! % 5).toBe(0);
  });

  it('does not drop after a single bad session', () => {
    expect(suggest([s('2', 135, [8, 8, 7, 6]), s('1', 135, [10, 10, 9, 9])], bench, null).kind).toBe('hold');
  });

  it('does not drop when the load changed between sessions', () => {
    expect(suggest([s('3', 140, [8, 8, 7, 6]), s('2', 135, [9, 9, 8, 8]), s('1', 135, [10, 10, 10, 10])], bench, null).kind).toBe('hold');
  });

  it('starts from the program starting weight, or blank', () => {
    expect(suggest([], bench, 115)).toMatchObject({ kind: 'start', weight_lb: 115, reps: 8 });
    expect(suggest([], bench, null)).toMatchObject({ kind: 'none', weight_lb: null });
  });

  it('works in total load including the bar, never per side', () => {
    // "45 per side" on a 45 lb bar is 135 total, and the increase is on the total.
    expect(totalFromPerSide(45)).toBe(135);
    expect(perSideFromTotal(135)).toBe(45);
    const r = suggest([s('d', totalFromPerSide(45), [10, 10, 10, 10])], bench, null);
    expect(r.weight_lb).toBe(140);
    expect(perSideFromTotal(r.weight_lb!)).toBe(47.5);
  });
});

describe('effort and assisted moves', () => {
  it('holds when every set hit the top but it felt hard', () => {
    const r = suggest([{ ...s('2026-12-10', 135, [10, 10, 10, 10]), effort: 'hard' }], bench, null);
    expect(r).toMatchObject({ kind: 'hold', weight_lb: 135 });
  });
  it('goes up when it felt about right', () => {
    expect(suggest([{ ...s('2026-12-10', 135, [10, 10, 10, 10]), effort: 'right' }], bench, null).weight_lb).toBe(140);
  });
  it('assisted: progress takes assistance off', () => {
    expect(suggest([s('2026-12-10', 60, [10, 10, 10, 10])], { ...bench, assisted: true }, null)).toMatchObject({ kind: 'increase', weight_lb: 55 });
  });
});
