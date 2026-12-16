/**
 * Small, rule-based adjustments drawn from what you actually log:
 * - an alternate picked 3 times running is offered as the new default;
 * - an accessory skipped 3 times running is hidden, then brought back now and then;
 * - a key lift is never hidden, only nudged;
 * - the 2-week weight trend and the week's steps produce one line of advice each.
 */
import type { AppData } from './data/types';
import { addDays } from './dates';
import { dailyWeights, rollingAverage } from './metrics';
import type { Slot } from './program/schedule';

const STREAK = 3;

type Outcome = { kind: 'done' } | { kind: 'skipped' } | { kind: 'alt'; id: string };

export type SlotAdvice =
  | { kind: 'make-default'; alt: string; times: number }
  | { kind: 'nudge'; times: number }
  | { kind: 'hidden'; times: number }
  | { kind: 'comeback'; times: number };

/** What happened to this slot in past gym sessions of its day, newest first. */
export function slotOutcomes(data: AppData, slot: Slot, excludeSessionId?: string): Outcome[] {
  const withSets = new Set(data.sets.map((s) => s.session_id));
  return data.sessions
    .filter((s) => s.id !== excludeSessionId && s.program_day_id === slot.weekday && s.finished_at && !s.is_trainer_session && !s.low_recovery && withSets.has(s.id))
    .sort((a, b) => b.date.localeCompare(a.date) || b.started_at.localeCompare(a.started_at))
    .map((s): Outcome => {
      const sets = data.sets.filter((x) => x.session_id === s.id && x.program_exercise_id === slot.id);
      if (!sets.length) return { kind: 'skipped' };
      const alt = sets.find((x) => x.performed_exercise_id !== slot.exercise_id);
      return alt ? { kind: 'alt', id: alt.performed_exercise_id } : { kind: 'done' };
    });
}

export function slotAdvice(outcomes: Outcome[], keyLift: boolean): SlotAdvice | null {
  const first = outcomes[0];
  if (!first || first.kind === 'done') return null;
  let n = 0;
  if (first.kind === 'alt') {
    while (n < outcomes.length && outcomes[n].kind === 'alt' && (outcomes[n] as { id: string }).id === first.id) n++;
    return n >= STREAK ? { kind: 'make-default', alt: first.id, times: n } : null;
  }
  while (n < outcomes.length && outcomes[n].kind === 'skipped') n++;
  if (n < STREAK) return null;
  if (keyLift) return { kind: 'nudge', times: n };
  // Hidden for 3 sessions, then shown once, and so on (skips 6, 10, 14…).
  return (n - STREAK) % 4 === 3 ? { kind: 'comeback', times: n } : { kind: 'hidden', times: n };
}

export type Insight = { tone: 'good' | 'warn'; text: string };

const fmt1 = (n: number) => Math.abs(n).toFixed(1);

/** Weekly advice from the weight trend and steps. */
export function insights(data: AppData, today: string): Insight[] {
  const out: Insight[] = [];
  const avg = rollingAverage(dailyWeights(data.measurements, data.settings.timezone));
  const last = avg.at(-1);
  if (last && last.date >= addDays(today, -7)) {
    const before = [...avg].reverse().find((p) => p.date <= addDays(last.date, -14));
    if (before && before.date >= addDays(last.date, -21)) {
      const perWeek = ((last.avg - before.avg) / Math.max(1, (Date.parse(last.date) - Date.parse(before.date)) / 86_400_000)) * 7;
      if (perWeek > -0.5) {
        out.push({ tone: 'warn', text: `Weight is ${perWeek > 0 ? 'up' : 'down'} ${fmt1(perWeek)} lb a week over 2 weeks. Add 10 minutes to each walk this week.` });
      } else if (perWeek < -2) {
        out.push({ tone: 'warn', text: `Losing ${fmt1(perWeek)} lb a week, faster than ideal. Eat a little more on lift days to keep your muscle.` });
      } else {
        out.push({ tone: 'good', text: `On track: down ${fmt1(perWeek)} lb a week.` });
      }
    }
  }
  const week = data.activity.filter((a) => a.date >= addDays(today, -7) && a.date < today && a.steps);
  if (week.length >= 4) {
    const steps = week.reduce((s, a) => s + (a.steps ?? 0), 0) / week.length;
    if (steps < 7000) out.push({ tone: 'warn', text: `Steps averaged ${Math.round(steps).toLocaleString()} this week. A 15-minute walk after meals gets you to 8,000.` });
  }
  return out;
}
