import { describe, expect, it } from 'vitest';
import { parseHaeDate, parseHealthPayload } from '@/lib/health/parse';

const payload = {
  data: {
    metrics: [
      { name: 'weight_body_mass', units: 'lb', data: [{ date: '2025-03-01 07:01:00 -0600', qty: 180.4, source: 'Synthetic Scale' }] },
      { name: 'body_fat_percentage', units: '%', data: [{ date: '2025-03-01 07:01:00 -0600', qty: 19.1 }] },
      { name: 'step_count', units: 'count', data: [{ date: '2025-03-01 00:00:00 -0600', qty: 8123 }] },
      { name: 'sleep_analysis', units: 'hr', data: [{ date: '2025-03-01 00:00:00 -0600', totalSleep: 7.25 }] },
      { name: 'heart_rate', units: 'count/min', data: [{ date: '2025-03-01 07:00:00 -0600', qty: 60 }] },
    ],
  },
};

describe('Health Auto Export payload', () => {
  it('merges weight and body fat at the same timestamp into one scale reading', () => {
    const r = parseHealthPayload(payload);
    expect(r.measurements).toEqual([{ measured_at: '2025-03-01T13:01:00.000Z', weight_lb: 180.4, body_fat_pct: 19.1 }]);
  });

  it('maps steps and sleep to the local day', () => {
    const r = parseHealthPayload(payload);
    expect(r.activity).toEqual([{ date: '2025-03-01', steps: 8123, sleep_hours: 7.25 }]);
    expect(r.skipped).toBe(1);
  });

  it('converts kg and fractional body fat', () => {
    const r = parseHealthPayload({ data: { metrics: [
      { name: 'body_mass', units: 'kg', data: [{ date: '2025-03-02 07:00:00 -0600', qty: 80 }] },
      { name: 'body_fat_percentage', units: '%', data: [{ date: '2025-03-02 07:00:00 -0600', qty: 0.191 }] },
    ] } });
    expect(r.measurements[0]).toMatchObject({ weight_lb: 176.4, body_fat_pct: 19.1 });
  });

  it('rejects bad values and envelopes', () => {
    const r = parseHealthPayload({ data: { metrics: [{ name: 'body_mass', units: 'lb', data: [{ date: 'yesterday', qty: 1 }, { date: '2025-03-02 07:00:00 -0600', qty: -5 }] }] } });
    expect(r.measurements).toEqual([]);
    expect(r.errors).toHaveLength(2);
    expect(() => parseHealthPayload({})).toThrow();
  });

  it('parses Health Auto Export dates', () => {
    expect(parseHaeDate('2025-03-01 07:01:00 -0600')).toBe('2025-03-01T13:01:00.000Z');
    expect(parseHaeDate('2025-03-01T07:01:00Z')).toBe('2025-03-01T07:01:00.000Z');
    expect(parseHaeDate('garbage')).toBeNull();
  });
});

describe('Apple Shortcut payload', () => {
  const now = new Date('2026-12-16T21:00:00-06:00');
  it('reads weight, body fat, steps and sleep, with numbers as text', () => {
    const r = parseHealthPayload({ weight: '181.24', weight_date: '2026-12-16T07:01:00-06:00', body_fat: 0.185, steps: '8123', sleep_hours: 7.25 }, 'America/Chicago', now);
    expect(r.measurements).toEqual([{ measured_at: '2026-12-16T13:01:00.000Z', weight_lb: 181.2, body_fat_pct: 18.5 }]);
    expect(r.activity).toEqual([{ date: '2026-12-16', steps: 8123, sleep_hours: 7.25 }]);
  });
  it('skips weight without a readable date so reruns do not duplicate it', () => {
    const r = parseHealthPayload({ weight: 180, steps: 10 }, 'America/Chicago', now);
    expect(r.measurements).toEqual([]);
    expect(r.errors[0]).toMatch(/weight_date/);
  });
  it('reads local date formats in the user time zone', () => {
    for (const d of ['Dec 12, 2026 at 12:43 PM', '12/12/26, 12:43\u202fPM', 'December 12, 2026 12:43 PM', '12/12/26, 12:43 PM\n12/16/26, 9:00 PM']) {
      expect(parseHealthPayload({ weight: 167.6, weight_date: d }, 'America/Chicago', now).measurements[0].measured_at, d).toBe('2026-12-12T18:43:00.000Z');
    }
  });
  it('rejects an empty payload and out-of-range values', () => {
    expect(() => parseHealthPayload({}, 'America/Chicago', now)).toThrow(/Nothing to save/);
    expect(parseHealthPayload({ weight: 5000, weight_date: '2026-12-16T07:00:00-06:00' }, 'America/Chicago', now).errors).toContain('weight: out of range');
  });
  it('accepts values with units and thousands separators', () => {
    const r = parseHealthPayload({ weight: '181.2 lb', weight_date: '2026-12-16T07:00:00-06:00', body_fat: '18.5%', steps: '8,123 steps' }, 'America/Chicago', now);
    expect(r.measurements[0]).toMatchObject({ weight_lb: 181.2, body_fat_pct: 18.5 });
    expect(r.activity[0].steps).toBe(8123);
  });
});

describe('Shortcut step history', () => {
  const now = new Date('2026-12-22T23:00:00Z'); // 5 PM in Chicago
  it('saves a week of daily totals, one per date, so missed days fill in', () => {
    const r = parseHealthPayload({
      steps: '6012\n8,450\n3120',
      steps_dates: 'Dec 20, 2026 at 12:00 AM\nDec 21, 2026 at 12:00 AM\nDec 22, 2026 at 12:00 AM',
      active_kcal: [410, 520], active_dates: ['2026-12-21T00:00:00-06:00', '2026-12-22T00:00:00-06:00'],
    }, 'America/Chicago', now);
    expect(r.activity).toEqual([
      { date: '2026-12-20', steps: 6012 },
      { date: '2026-12-21', steps: 8450, active_kcal: 410 },
      { date: '2026-12-22', steps: 3120, active_kcal: 520 },
    ]);
  });
  it('adds up loose samples for today instead of keeping only the first one', () => {
    const r = parseHealthPayload({ steps: '45\n1200\n830' }, 'America/Chicago', now);
    expect(r.activity).toEqual([{ date: '2026-12-22', steps: 2075 }]);
  });
});
