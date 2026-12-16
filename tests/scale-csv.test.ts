import { describe, expect, it } from 'vitest';
import { parseScaleCsv } from '@/lib/import/scale-csv';

// Synthetic rows only. Never put real readings in tests.
const HEADER = 'measured_at,weight_lb,bmi,body_fat_pct,fat_free_lb,subcutaneous_fat_pct,visceral_fat,body_water_pct,skeletal_muscle_pct,muscle_mass_lb,bone_mass_lb,protein_pct,bmr_kcal,metabolic_age';
const CSV = [
  HEADER,
  '2025-01-15T07:30:00,181.4,25.3,19.2,146.6,17.0,8.0,57.1,50.2,138.0,7.3,17.9,1850.0,30.0',
  '2025-07-15T07:30:00,180.0,,,,,,,,,,,,',
  '2025-07-15T07:30:00,180.0,,,,,,,,,,,,',
  'not-a-date,180,,,,,,,,,,,,',
  '2025-07-16T07:30:00,abc,,,,,,,,,,,,',
].join('\n');

describe('scale CSV import', () => {
  const r = parseScaleCsv(CSV);

  it('parses rows as source scale with America/Chicago wall times', () => {
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ source: 'scale', weight_lb: 181.4, bmi: 25.3, body_fat_pct: 19.2 });
    expect(r.rows[0].measured_at).toBe('2025-01-15T13:30:00.000Z'); // CST, UTC-6
    expect(r.rows[1].measured_at).toBe('2025-07-15T12:30:00.000Z'); // CDT, UTC-5
  });

  it('treats blanks as missing', () => {
    expect(r.rows[1]).toMatchObject({ weight_lb: 180, bmi: null, body_fat_pct: null, raw_json: {} });
  });

  it('keeps scale muscle numbers only in raw_json, never as skeletal muscle mass', () => {
    expect(r.rows[0].raw_json).toMatchObject({ skeletal_muscle_pct: 50.2, muscle_mass_lb: 138 });
    expect(r.rows[0]).not.toHaveProperty('skeletal_muscle_lb');
  });

  it('reports invalid lines and duplicates within the file', () => {
    expect(r.invalid.map((i) => i.line)).toEqual([5, 6]);
    expect(r.duplicatesInFile).toBe(1);
  });

  it('rejects a file without the expected columns', () => {
    expect(() => parseScaleCsv('a,b\n1,2')).toThrow(/measured_at/);
  });
});
