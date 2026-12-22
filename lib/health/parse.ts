/**
 * Parses either an Apple Shortcut's flat payload (below) or a Health Auto
 * Export "REST API" JSON payload
 * ({ data: { metrics: [{ name, units, data: [...] }] } }).
 *
 * - body_mass / weight_body_mass and body_fat_percentage → scale readings,
 *   merged by timestamp.
 * - step_count → daily steps (summed per local day if samples arrive).
 * - sleep_analysis → daily sleep hours (aggregated "totalSleep" or "asleep").
 */
import { localDateOf, zonedWallTimeToISO } from '../dates';

export type HealthMeasurement = { measured_at: string; weight_lb?: number; body_fat_pct?: number };
export type HealthActivity = { date: string; steps?: number; sleep_hours?: number; active_kcal?: number };
export type HealthParse = { measurements: HealthMeasurement[]; activity: HealthActivity[]; skipped: number; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Health Auto Export dates look like "2026-12-12 07:01:00 -0600". */
export function parseHaeDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?)\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(raw.trim());
  if (!m) return null;
  const [, date, time, zone] = m;
  let offset = 'Z';
  if (zone && zone !== 'Z') offset = zone.includes(':') ? zone : `${zone.slice(0, 3)}:${zone.slice(3)}`;
  const d = new Date(`${date}T${time.length === 5 ? `${time}:00` : time}${offset}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const WEIGHT = new Set(['body_mass', 'weight_body_mass']);
const BODY_FAT = new Set(['body_fat_percentage']);
const STEPS = new Set(['step_count']);
const SLEEP = new Set(['sleep_analysis']);
const ACTIVE = new Set(['active_energy']);
const MAX_POINTS = 5000;

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseFloat(v.replace(/,/g, '')) : NaN; // "8,123 steps", "181.2 lb"
  return Number.isFinite(n) ? n : null;
};

/**
 * A date as a Shortcut may format it: ISO 8601, or local wall time such as
 * "Dec 12, 2026 at 12:43 PM" or "12/12/26, 12:43 PM" (read in the user's zone).
 */
export function parseShortcutDate(input: unknown, timeZone: string): string | null {
  // A list of dates arrives one per line; the first is the newest sample.
  const raw = typeof input === 'string' ? (input.split(/\r?\n/).find((l) => l.trim()) ?? '').trim() : input;
  const iso = parseHaeDate(raw);
  if (iso || typeof raw !== 'string') return iso;
  const cleaned = raw.replace(/[\u202f\u00a0]/g, ' ').replace(/\s+at\s+/i, ' ').trim();
  if (!/\d/.test(cleaned) || /[+-]\d{2}:?\d{2}$|Z$|GMT|UTC/i.test(cleaned)) return null;
  const d = new Date(`${cleaned} UTC`);
  if (Number.isNaN(d.getTime())) return null;
  const wall = d.toISOString().slice(0, 19);
  return zonedWallTimeToISO(wall, timeZone);
}

/** A Shortcut list arrives as an array or as text with one item per line. */
function lines(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') return v.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return v === undefined || v === null ? [] : [v];
}

/**
 * Daily totals from a Shortcut. With dates (one per value, as "Find Health
 * Samples … Group By Day" gives), each value is that day's total, so a week can
 * be sent at once and missed days fill in. Without dates every value counts
 * toward today: a lone number is today's total, and loose samples are summed
 * rather than keeping only the first one.
 */
function dailyTotals(values: unknown, dates: unknown, timeZone: string, today: string): Map<string, number> {
  const out = new Map<string, number>();
  const vs = lines(values).map(num);
  const ds = lines(dates);
  vs.forEach((v, i) => {
    if (v === null) return;
    const at = ds.length ? parseShortcutDate(ds[i], timeZone) : null;
    const date = at ? localDateOf(at, timeZone) : today;
    if (ds.length && !at) return; // a value whose date cannot be read is dropped, not guessed
    out.set(date, ds.length ? v : (out.get(date) ?? 0) + v);
  });
  return out;
}

/**
 * The flat payload an Apple Shortcut sends:
 * { "weight": 181.2, "weight_date": "2026-12-16T07:01:00-06:00", "body_fat": 18.5, "steps": 8123, "sleep_hours": 7.2 }
 * Every field is optional; numbers may arrive as text. Weight is in lb.
 * steps and active_kcal may also be lists of daily totals with matching
 * steps_dates and active_dates lists (the last 7 days, grouped by day).
 * Weight needs its own date: without one, the latest reading would be saved
 * again under a new time on every run.
 */
function parseShortcutPayload(input: Obj, timeZone: string, now: Date): HealthParse {
  const errors: string[] = [];
  const measurements: HealthMeasurement[] = [];
  const activity: HealthActivity[] = [];
  const weight = num(input.weight);
  const fat = num(input.body_fat);
  if (weight !== null || fat !== null) {
    const at = parseShortcutDate(input.weight_date, timeZone);
    if (!at) {
      const got = input.weight_date === undefined ? 'nothing' : JSON.stringify(input.weight_date).slice(0, 60);
      errors.push(`weight_date: missing or unreadable (got ${got}), weight not saved`);
    }
    const row: HealthMeasurement = { measured_at: at ?? '' };
    if (weight !== null) {
      if (weight > 0 && weight < 1000) row.weight_lb = Math.round(weight * 10) / 10;
      else errors.push('weight: out of range');
    }
    if (fat !== null) {
      const pct = fat <= 1 ? fat * 100 : fat;
      if (pct > 0 && pct <= 100) row.body_fat_pct = Math.round(pct * 100) / 100;
      else errors.push('body fat: out of range');
    }
    if (at && (row.weight_lb !== undefined || row.body_fat_pct !== undefined)) measurements.push(row);
  }
  const today = localDateOf(now.toISOString(), timeZone);
  const days = new Map<string, HealthActivity>();
  const dayRow = (date: string) => days.get(date) ?? days.set(date, { date }).get(date)!;
  const daily = (key: 'steps' | 'active_kcal', values: unknown, dates: unknown, max: number) => {
    for (const [date, total] of dailyTotals(values, dates, timeZone, today)) {
      if (total < 0 || total >= max) { errors.push(`${key}: out of range on ${date}`); continue; }
      dayRow(date)[key] = Math.round(total);
    }
  };
  daily('steps', input.steps, input.steps_dates, 200_000);
  daily('active_kcal', input.active_kcal ?? input.active_energy, input.active_dates, 20_000);
  const sleep = num(input.sleep_hours);
  if (sleep !== null && sleep >= 0 && sleep <= 24) dayRow(today).sleep_hours = Math.round(sleep * 100) / 100;
  activity.push(...days.values());
  if (!measurements.length && !activity.length && !errors.length) throw new Error('Nothing to save: send weight, body_fat, steps, active_kcal or sleep_hours');
  return { measurements, activity, skipped: 0, errors };
}

export function parseHealthPayload(input: unknown, timeZone = 'America/Chicago', now = new Date()): HealthParse {
  if (isObj(input) && !('data' in input)) return parseShortcutPayload(input, timeZone, now);
  if (!isObj(input) || !isObj(input.data) || !Array.isArray(input.data.metrics)) {
    throw new Error('Expected { data: { metrics: [...] } }');
  }
  const measurements = new Map<string, HealthMeasurement>();
  const activity = new Map<string, HealthActivity>();
  const errors: string[] = [];
  let skipped = 0;
  let points = 0;

  for (const metric of input.data.metrics) {
    if (!isObj(metric) || typeof metric.name !== 'string' || !Array.isArray(metric.data)) {
      errors.push('Malformed metric');
      continue;
    }
    const name = metric.name;
    const units = typeof metric.units === 'string' ? metric.units.trim().toLowerCase() : '';
    const known = WEIGHT.has(name) || BODY_FAT.has(name) || STEPS.has(name) || SLEEP.has(name) || ACTIVE.has(name);
    if (!known) { skipped += metric.data.length; continue; }

    for (const point of metric.data) {
      if (++points > MAX_POINTS) throw new Error('Payload too large');
      if (!isObj(point)) { errors.push(`${name}: malformed point`); continue; }
      const at = parseHaeDate(point.date ?? point.sleepEnd ?? point.endDate);
      if (!at) { errors.push(`${name}: bad date`); continue; }

      if (SLEEP.has(name)) {
        const hours = [point.totalSleep, point.asleep].find((v) => typeof v === 'number' && Number.isFinite(v)) as number | undefined;
        if (hours === undefined || hours < 0 || hours > 24) { errors.push('sleep: bad value'); continue; }
        // Sleep belongs to the day you wake up.
        const date = localDateOf(at, timeZone);
        const row = activity.get(date) ?? { date };
        row.sleep_hours = Math.round(hours * 100) / 100;
        activity.set(date, row);
        continue;
      }

      const qty = point.qty;
      if (typeof qty !== 'number' || !Number.isFinite(qty) || qty < 0) { errors.push(`${name}: bad value`); continue; }

      if (STEPS.has(name)) {
        const date = localDateOf(at, timeZone);
        const row = activity.get(date) ?? { date };
        row.steps = (row.steps ?? 0) + Math.round(qty);
        activity.set(date, row);
      } else if (ACTIVE.has(name)) {
        const date = localDateOf(at, timeZone);
        const row = activity.get(date) ?? { date };
        const kcal = units === 'kj' ? qty / 4.184 : qty;
        row.active_kcal = (row.active_kcal ?? 0) + Math.round(kcal);
        activity.set(date, row);
      } else if (WEIGHT.has(name)) {
        let lb = qty;
        if (units === 'kg') lb = qty * 2.20462262;
        else if (units && units !== 'lb' && units !== 'lbs') { errors.push(`weight: unsupported unit ${units}`); continue; }
        if (lb <= 0 || lb >= 1000) { errors.push('weight: out of range'); continue; }
        const row = measurements.get(at) ?? { measured_at: at };
        row.weight_lb = Math.round(lb * 10) / 10;
        measurements.set(at, row);
      } else {
        // Apple Health stores fractions (0.164) in some exports and percents (16.4) in others.
        const pct = qty <= 1 ? qty * 100 : qty;
        if (pct > 100) { errors.push('body fat: out of range'); continue; }
        const row = measurements.get(at) ?? { measured_at: at };
        row.body_fat_pct = Math.round(pct * 100) / 100;
        measurements.set(at, row);
      }
    }
  }
  return { measurements: [...measurements.values()], activity: [...activity.values()], skipped, errors };
}
