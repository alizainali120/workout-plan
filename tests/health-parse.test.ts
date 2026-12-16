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
