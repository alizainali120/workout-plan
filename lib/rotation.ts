/**
 * Workouts follow a rotation instead of the calendar: whatever you did last,
 * the next gym workout comes after it. Picking a different one today moves the
 * rotation along from there.
 */
import { addDays } from './dates';
import type { AppData } from './data/types';
import { sessionCounts } from './workout';

export const GYM_ROTATION = [1, 2, 4, 5, 6] as const;
export const CARDIO_ID = 3;
export const REST_ID = 7;
export const HOME_ID = 8;
export const CORE_ID = 9;
/** Power and core (med ball, push press, pull-ups): picked by hand, outside the rotation. */
export const POWER_ID = 10;
/** Order in the "Change" list. */
export const PICKER_ORDER = [...GYM_ROTATION, POWER_ID, HOME_ID, CORE_ID, CARDIO_ID, REST_ID];

/** Counting sessions, newest first. */
function history(data: AppData, before?: string) {
  return data.sessions
    .filter((s) => (!before || s.date < before) && sessionCounts(s, data.sets))
    .sort((a, b) => b.date.localeCompare(a.date) || b.started_at.localeCompare(a.started_at));
}

/** The gym workout after `id` in the rotation. */
export function gymAfter(id: number | undefined): number {
  const i = GYM_ROTATION.indexOf(id as (typeof GYM_ROTATION)[number]);
  return i < 0 ? GYM_ROTATION[0] : GYM_ROTATION[(i + 1) % GYM_ROTATION.length];
}

/** Next gym workout, from the last gym session before `today`. */
export function nextGym(data: AppData, today: string): number {
  const last = history(data, today).find((s) => (GYM_ROTATION as readonly number[]).includes(s.program_day_id));
  return gymAfter(last?.program_day_id);
}

/** Today's suggestion: rest after three training days in a row, otherwise the next gym workout. */
export function recommend(data: AppData, today: string): number {
  const trained = new Set(
    history(data, today)
      .filter((s) => (GYM_ROTATION as readonly number[]).includes(s.program_day_id) || s.program_day_id === HOME_ID || s.program_day_id === POWER_ID)
      .map((s) => s.date),
  );
  if ([1, 2, 3].every((n) => trained.has(addDays(today, -n)))) return REST_ID;
  // At most 5 training days in any 7.
  if ([1, 2, 3, 4, 5, 6].filter((n) => trained.has(addDays(today, -n))).length >= 5) return REST_ID;
  return nextGym(data, today);
}

/** The gym workouts that follow today's choice. */
export function upcoming(data: AppData, today: string, current: number, n = 3): number[] {
  const out: number[] = [];
  let id = (GYM_ROTATION as readonly number[]).includes(current) ? current : undefined;
  if (id === undefined) {
    out.push(nextGym(data, today));
    id = out[0];
  }
  while (out.length < n) {
    id = gymAfter(id);
    out.push(id);
  }
  return out;
}

/** Days since a workout was last done, or null if never. */
export function daysSince(data: AppData, today: string, id: number): number | null {
  const last = history(data, today).find((s) => s.program_day_id === id);
  return last ? Math.round((Date.parse(today) - Date.parse(last.date)) / 86_400_000) : null;
}

/** Workouts you add often, most used first. */
export function frequentExtras(data: AppData): string[] {
  const count = new Map<string, number>();
  const seen = new Set<string>();
  for (const s of data.sets) {
    if (!s.program_exercise_id.startsWith('extra-') || seen.has(`${s.session_id}:${s.performed_exercise_id}`)) continue;
    seen.add(`${s.session_id}:${s.performed_exercise_id}`);
    count.set(s.performed_exercise_id, (count.get(s.performed_exercise_id) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
