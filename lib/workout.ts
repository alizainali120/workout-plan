import { suggest, type LoggedSet, type PastSession, type Suggestion } from './progression';
import type { Slot } from './program/schedule';
import type { ExerciseDef } from './program/types';
import type { AppData, Effort, SessionRecord, SetRecord } from './data/types';

const EFFORTS: readonly string[] = ['easy', 'right', 'hard'];
/** How an exercise felt in a session, if tapped. */
export function effortOf(session: SessionRecord | undefined, exerciseId: string): Effort | undefined {
  const v = session?.checklist[`effort:${exerciseId}`];
  return typeof v === 'string' && EFFORTS.includes(v) ? (v as Effort) : undefined;
}

/** Past sessions of one exercise, newest first, excluding the current session. */
export function historyFor(data: AppData, exerciseId: string, excludeSessionId?: string): PastSession[] {
  const byId = new Map(data.sessions.map((s) => [s.id, s]));
  const grouped = new Map<string, SetRecord[]>();
  for (const set of data.sets) {
    if (set.performed_exercise_id !== exerciseId || set.session_id === excludeSessionId) continue;
    grouped.set(set.session_id, [...(grouped.get(set.session_id) ?? []), set]);
  }
  return [...grouped.entries()]
    .filter(([id]) => byId.has(id))
    .map(([id, sets]) => ({
      date: byId.get(id)!.date,
      startedAt: byId.get(id)!.started_at,
      effort: effortOf(byId.get(id), exerciseId),
      sets: sets.sort((a, b) => a.set_number - b.set_number).map<LoggedSet>((s) => ({ weight_lb: Number(s.weight_lb), reps: s.reps, form_ok: s.form_ok })),
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt))
    .map(({ date, sets, effort }) => ({ date, sets, effort }));
}

export type Prefill = {
  suggestion: Suggestion;
  last: PastSession | null;
  /** Suggested weight × reps for each set. */
  rows: { weight_lb: number | null; reps: number }[];
};

export function prefillFor(data: AppData, slot: Slot, exercise: ExerciseDef, excludeSessionId?: string, easy = false): Prefill {
  const history = historyFor(data, exercise.id, excludeSessionId);
  const increment = exercise.equipment === 'bodyweight' ? 0 : exercise.increment_lb;
  let suggestion = suggest(history, { ...slot, increment_lb: increment, assisted: exercise.id.startsWith('assisted-') }, exercise.start_weight_lb);
  if (easy && suggestion.kind === 'increase' && history[0]) {
    const top = topSet(history[0].sets);
    suggestion = { kind: 'hold', weight_lb: top?.weight_lb ?? suggestion.weight_lb, reps: slot.rep_min, reason: 'Easy day: same weight as last time, and stop 2–3 reps before it gets hard.' };
  } else if (easy) {
    suggestion = { ...suggestion, reason: `Easy day: ${suggestion.reason.charAt(0).toLowerCase()}${suggestion.reason.slice(1)} Stop 2–3 reps before it gets hard.` };
  }
  const last = history[0] ?? null;
  const rows = Array.from({ length: slot.sets }, (_, i) => {
    // On a hold, repeat last time's reps per set; otherwise start at the bottom of the range.
    const lastReps = suggestion.kind === 'hold' ? last?.sets[i]?.reps ?? last?.sets.at(-1)?.reps : undefined;
    return { weight_lb: suggestion.weight_lb, reps: Math.min(slot.rep_max, lastReps ?? suggestion.reps) };
  });
  return { suggestion, last, rows };
}

/** Heaviest set (ties broken by reps). */
export function topSet<T extends { weight_lb: number; reps: number }>(sets: T[]): T | null {
  return sets.reduce<T | null>((best, s) => (!best || s.weight_lb > best.weight_lb || (s.weight_lb === best.weight_lb && s.reps > best.reps) ? s : best), null);
}

export function formatSets(sets: { weight_lb: number; reps: number }[]): string {
  if (sets.length === 0) return '';
  const sameWeight = sets.every((s) => s.weight_lb === sets[0].weight_lb);
  if (sameWeight) return `${fmt(sets[0].weight_lb)} × ${sets.map((s) => s.reps).join(', ')}`;
  return sets.map((s) => `${fmt(s.weight_lb)}×${s.reps}`).join(', ');
}

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '–';
  return Number.isInteger(n) ? String(n) : n.toFixed(digits).replace(/\.0$/, '');
}

/** Week 1 starts with the first logged workout (or today, before any). */
export function trainingStart(data: AppData, today: string): string {
  return data.sessions.reduce((min, s) => (s.date < min ? s.date : min), today);
}

/** A session counts once it has a logged set, is finished, or was trainer-led. */
export function sessionCounts(s: SessionRecord, sets: SetRecord[]): boolean {
  return !!s.finished_at || s.is_trainer_session || sets.some((x) => x.session_id === s.id);
}

/** Latest top set of each tracked lift, across its exercise ids. */
export function latestTopSet(data: AppData, exerciseIds: readonly string[]) {
  const sessions = new Map(data.sessions.map((s) => [s.id, s]));
  let best: { date: string; weight_lb: number; reps: number; exerciseId: string } | null = null;
  const bySession = new Map<string, SetRecord[]>();
  for (const s of data.sets) if (exerciseIds.includes(s.performed_exercise_id)) bySession.set(s.session_id, [...(bySession.get(s.session_id) ?? []), s]);
  for (const [id, sets] of bySession) {
    const date = sessions.get(id)?.date;
    const top = topSet(sets.map((x) => ({ ...x, weight_lb: Number(x.weight_lb) })));
    if (!date || !top) continue;
    if (!best || date > best.date) best = { date, weight_lb: top.weight_lb, reps: top.reps, exerciseId: top.performed_exercise_id };
  }
  return best;
}

export function topSetSeries(data: AppData, exerciseIds: readonly string[]) {
  const sessions = new Map(data.sessions.map((s) => [s.id, s]));
  const bySession = new Map<string, SetRecord[]>();
  for (const s of data.sets) if (exerciseIds.includes(s.performed_exercise_id)) bySession.set(s.session_id, [...(bySession.get(s.session_id) ?? []), s]);
  return [...bySession.entries()]
    .map(([id, sets]) => {
      const top = topSet(sets.map((x) => ({ ...x, weight_lb: Number(x.weight_lb) })));
      return { date: sessions.get(id)?.date ?? '', weight: top?.weight_lb ?? 0, reps: top?.reps ?? 0 };
    })
    .filter((p) => p.date)
    .sort((a, b) => a.date.localeCompare(b.date));
}
