/**
 * Cardio you actually did (minutes, incline, speed), kept in the session's
 * checklist under log:<item id>. Walk advice comes from your own history, and
 * anything outside the plan for a lean cut gets one plain reminder.
 */
import type { AppData, CardioLog, SessionRecord } from './data/types';

export type CardioKind = CardioLog['kind'];

export const logKey = (itemId: string) => `log:${itemId}`;

export const FIELDS: Record<CardioKind, { key: 'minutes' | 'incline' | 'mph' | 'rounds'; label: string; step: number }[]> = {
  walk: [{ key: 'minutes', label: 'min', step: 1 }, { key: 'incline', label: '% incline', step: 0.5 }, { key: 'mph', label: 'mph', step: 0.1 }],
  run: [{ key: 'minutes', label: 'min', step: 1 }, { key: 'mph', label: 'mph (treadmill)', step: 0.1 }],
  hiit: [{ key: 'minutes', label: 'min', step: 1 }, { key: 'rounds', label: 'rounds', step: 1 }],
  other: [{ key: 'minutes', label: 'min', step: 1 }],
};

export function getLog(session: SessionRecord | undefined, itemId: string): CardioLog | null {
  const v = session?.checklist[logKey(itemId)];
  return v && typeof v === 'object' ? v : null;
}

const n = (v: number | null | undefined) => (v === null || v === undefined ? null : Number(v));

export function summary(log: CardioLog): string {
  const parts: string[] = [];
  if (n(log.minutes)) parts.push(`${log.minutes} min`);
  if (n(log.incline) !== null) parts.push(`${log.incline}%`);
  if (n(log.mph)) parts.push(`${log.mph} mph`);
  if (n(log.rounds)) parts.push(`${log.rounds} rounds`);
  return parts.join(' · ');
}

/** A reminder when a session works against the goal (keep muscle, lose fat, recover for lifting). */
export function offPlan(log: CardioLog): string | null {
  const incline = n(log.incline) ?? 0;
  const mph = n(log.mph) ?? 0;
  const minutes = n(log.minutes) ?? 0;
  if (log.kind === 'walk' && (incline > 12 || (incline >= 10 && mph > 3.5))) {
    return 'That walk was steeper or faster than planned. Very steep walking is hard cardio that tires your legs for lifting. Keep it at 12% or less, at a pace where you can still talk.';
  }
  if (log.kind === 'hiit' && minutes > 15) {
    return 'HIIT ran past 15 minutes. Short and hard works best; longer eats into recovery for lifting.';
  }
  if (log.kind === 'run' && minutes > 45) {
    return 'A long run on a cut can cost muscle. Keep runs to 20–40 easy minutes.';
  }
  return null;
}

/** Walk logs, newest first. */
export function walkHistory(data: AppData, excludeSessionId?: string): CardioLog[] {
  return data.sessions
    .filter((s) => s.id !== excludeSessionId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.started_at.localeCompare(a.started_at))
    .flatMap((s) => Object.entries(s.checklist).filter(([k, v]) => k.startsWith('log:') && v && typeof v === 'object' && v.kind === 'walk' && !v.easy).map(([, v]) => v as CardioLog));
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** What to set the treadmill to, from your last walk. */
export function walkAdvice(history: CardioLog[]): { text: string; warn?: boolean; target?: Partial<CardioLog> } {
  const last = history.find((l) => n(l.incline) !== null || n(l.mph) !== null);
  if (!last) return { text: 'Start at 6–8% incline at about 3.0 mph: a pace where you can still talk. No holding the rails.', target: { incline: 7, mph: 3 } };
  const incline = n(last.incline) ?? 6;
  const mph = n(last.mph) ?? 3;
  if (offPlan(last)) {
    return { warn: true, text: `Last time was ${incline}% at ${mph} mph, harder than planned. Today try 10% at 3.0 mph.`, target: { incline: 10, mph: 3 } };
  }
  if (last.feel === 'hard') {
    return { text: `Last time: ${incline}% at ${mph} mph felt hard. Repeat it today, or drop 1% if your legs are tired.`, target: { incline, mph } };
  }
  // Progress only after two walks at the same setting, neither of them hard.
  const prev = history[history.indexOf(last) + 1];
  const steady = prev && (n(prev.incline) ?? 6) === incline && (n(prev.mph) ?? 3) === mph && prev.feel !== 'hard';
  if (!steady) {
    return { text: `Last time: ${incline}% at ${mph} mph. Repeat it once more; if it feels about right, go up next time. No holding the rails.`, target: { incline, mph } };
  }
  // Add 1% incline up to 12%, then 0.1 mph up to 3.5.
  const next = incline < 12 ? { incline: Math.min(12, incline + 1), mph } : { incline, mph: round1(Math.min(3.5, mph + 0.1)) };
  const same = next.incline === incline && next.mph === mph;
  return {
    text: same
      ? `Last time: ${incline}% at ${mph} mph. That is the top of the plan: repeat it and keep the rails free.`
      : `Last time: ${incline}% at ${mph} mph. Today try ${next.incline}% at ${next.mph} mph. No holding the rails.`,
    target: next,
  };
}
