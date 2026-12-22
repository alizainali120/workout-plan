/**
 * Daily goals as three rings, like Apple Health's activity rings:
 * a workout logged, 8,000 steps, and 160 g protein. Summed over a week or month.
 */
import { addDays, mondayOf } from './dates';
import type { AppData } from './data/types';
import { TARGETS } from './food';
import { REST_ID } from './rotation';
import { sessionCounts } from './workout';

export const GOALS = { steps: 8000, protein_g: TARGETS.protein_g, workoutsPerWeek: 5 } as const;

export type DayRings = {
  date: string;
  future: boolean;
  workout: boolean;
  /** null when nothing was synced or logged that day. */
  steps: number | null;
  protein_g: number | null;
};

export type RingSummary = {
  /** Days so far in the period (today included, future days not). */
  days: number;
  workouts: number;
  stepsGoal: number;
  proteinGoal: number;
  /** All three goals on the same day. */
  allThree: number;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function fractions(d: DayRings) {
  return {
    workout: d.workout ? 1 : 0,
    steps: d.steps === null ? 0 : clamp01(d.steps / GOALS.steps),
    protein: d.protein_g === null ? 0 : clamp01(d.protein_g / GOALS.protein_g),
  };
}

export function ringsFor(data: AppData, dates: string[], today: string): DayRings[] {
  const trained = new Set(
    data.sessions.filter((s) => s.program_day_id !== REST_ID && sessionCounts(s, data.sets)).map((s) => s.date),
  );
  const steps = new Map(data.activity.map((a) => [a.date, a.steps]));
  const protein = new Map<string, number>();
  for (const l of data.foodLogs) protein.set(l.date, (protein.get(l.date) ?? 0) + Number(l.protein_g));
  return dates.map((date) => ({
    date,
    future: date > today,
    workout: trained.has(date),
    steps: steps.get(date) ?? null,
    protein_g: protein.has(date) ? Math.round(protein.get(date)!) : null,
  }));
}

export function summarize(days: DayRings[]): RingSummary {
  const past = days.filter((d) => !d.future);
  const hit = past.map((d) => ({ w: d.workout, s: (d.steps ?? 0) >= GOALS.steps, p: (d.protein_g ?? 0) >= GOALS.protein_g }));
  return {
    days: past.length,
    workouts: hit.filter((h) => h.w).length,
    stepsGoal: hit.filter((h) => h.s).length,
    proteinGoal: hit.filter((h) => h.p).length,
    allThree: hit.filter((h) => h.w && h.s && h.p).length,
  };
}

/** Monday to Sunday, `offset` weeks before the current one. */
export function weekDates(today: string, offset = 0): string[] {
  const monday = addDays(mondayOf(today), -7 * offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Every date of the month `offset` months before the current one. */
export function monthDates(today: string, offset = 0): string[] {
  const [y, m] = today.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 - offset, 1));
  const out: string[] = [];
  for (const d = new Date(first); d.getUTCMonth() === first.getUTCMonth(); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}
