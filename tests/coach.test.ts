import { describe, expect, it } from 'vitest';
import { insights, slotAdvice } from '@/lib/coach';
import type { AppData } from '@/lib/data/types';

/** Synthetic: a daily weight sliding by `perWeek` lb a week for 4 weeks, plus optional waist readings. */
function weights(perWeek: number, waist: [string, number][] = []) {
  const measurements = Array.from({ length: 29 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 10, 17 + i, 14));
    return { measured_at: d.toISOString(), source: 'scale', weight_lb: 180 + (perWeek * i) / 7, waist_in: null, body_fat_pct: null };
  });
  for (const [date, w] of waist) measurements.push({ measured_at: `${date}T14:00:00Z`, source: 'manual', weight_lb: null as unknown as number, waist_in: w as unknown as null, body_fat_pct: null });
  return { measurements, activity: [], settings: { timezone: 'UTC' } } as unknown as AppData;
}
const today = '2026-12-16';

describe('weekly insights', () => {
  it('on track between 0.25 and 0.75 lb a week', () => {
    expect(insights(weights(-0.5), today)[0]).toMatchObject({ tone: 'good' });
  });
  it('too fast: eat more', () => {
    expect(insights(weights(-1.5), today)[0].text).toMatch(/Add 150–200 kcal/);
  });
  it('flat weight but waist down is progress', () => {
    expect(insights(weights(0, [['2026-11-25', 34], ['2026-12-15', 33.5]]), today)[0]).toMatchObject({ tone: 'good' });
  });
  it('flat: food first, walking last, using logged food', () => {
    const t = insights(weights(0), today, 2700)[0].text;
    expect(t).toMatch(/2,700 kcal/);
    expect(t.indexOf('food')).toBeLessThan(t.indexOf('walking'));
  });
});

const done = { kind: 'done' } as const;
const skip = { kind: 'skipped' } as const;
const alt = (id: string) => ({ kind: 'alt', id }) as const;

describe('slot advice', () => {
  it('offers an alternate picked 3 times running as the default', () => {
    expect(slotAdvice([alt('db'), alt('db'), alt('db'), done], false)).toEqual({ kind: 'make-default', alt: 'db', times: 3 });
    expect(slotAdvice([alt('db'), alt('db'), alt('other')], false)).toBeNull();
    expect(slotAdvice([alt('db'), alt('db')], false)).toBeNull();
  });
  const skips = (n: number) => Array.from({ length: n }, () => skip);
  it('asks after 3 skips instead of hiding', () => {
    expect(slotAdvice(skips(2), false)).toBeNull();
    expect(slotAdvice(skips(3), false, [], 's')).toEqual({ kind: 'ask', times: 3 });
  });
  it('once you choose hide, brings it back every fourth time', () => {
    const hide = ['hide:s'];
    expect([3, 4, 5, 6, 7, 10].map((n) => slotAdvice(skips(n), false, hide, 's')?.kind)).toEqual(['hidden', 'hidden', 'hidden', 'comeback', 'hidden', 'comeback']);
  });
  it('keep asks again only after 3 more skips', () => {
    expect(slotAdvice(skips(4), false, ['keep:s:3'], 's')).toBeNull();
    expect(slotAdvice(skips(6), false, ['keep:s:3'], 's')?.kind).toBe('ask');
  });
  it('never hides a key lift, only nudges', () => {
    expect(slotAdvice([skip, skip, skip], true)).toEqual({ kind: 'nudge', times: 3 });
  });
  it('says nothing once the exercise is done again', () => {
    expect(slotAdvice([done, skip, skip, skip], false)).toBeNull();
  });
});
