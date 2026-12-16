import { addDays, localDateOf } from './dates';

export type Measurement = {
  id?: string;
  measured_at: string;
  source: 'scale' | 'inbody' | 'manual';
  weight_lb: number | null;
  waist_in: number | null;
  body_fat_pct: number | null;
  skeletal_muscle_lb: number | null;
  body_fat_mass_lb: number | null;
  bmi: number | null;
};

/** Daily bodyweight from the home scale and Monday checks (never InBody). */
export function dailyWeights(rows: Measurement[], timeZone: string): { date: string; weight: number }[] {
  const byDay = new Map<string, number[]>();
  for (const r of rows) {
    if (r.source === 'inbody' || r.weight_lb === null) continue;
    const date = localDateOf(r.measured_at, timeZone);
    byDay.set(date, [...(byDay.get(date) ?? []), Number(r.weight_lb)]);
  }
  return [...byDay.entries()]
    .map(([date, ws]) => ({ date, weight: ws.reduce((a, b) => a + b, 0) / ws.length }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 7-day trailing average of daily weights, ending on each date with data. */
export function rollingAverage(daily: { date: string; weight: number }[], days = 7) {
  return daily.map((d) => {
    const from = addDays(d.date, -(days - 1));
    const window = daily.filter((x) => x.date >= from && x.date <= d.date);
    return { date: d.date, weight: d.weight, avg: window.reduce((a, b) => a + b.weight, 0) / window.length };
  });
}

/** The next InBody due date: the first due date, then every 4 weeks. */
export function nextInBodyDue(firstDue: string, lastScanDate: string | null): string {
  let due = firstDue;
  // A scan within the week before a due date (or later) satisfies it.
  while (lastScanDate && lastScanDate >= addDays(due, -6)) due = addDays(due, 28);
  return due;
}
