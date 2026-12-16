/**
 * Small, rule-based adjustments drawn from what you actually log:
 * - an alternate picked 3 times running is offered as the new default;
 * - an accessory skipped 3 times running asks: hide it, keep it, or swap it;
 *   once hidden it comes back now and then;
 * - a key lift is never hidden, only nudged;
 * - the 3-week weight trend (read with the waist) and the week's steps produce one line of advice each.
 *   Food is the first lever; walking is added last.
 */
import type { AppData } from './data/types';
import { addDays, localDateOf } from './dates';
import { dailyWeights, rollingAverage } from './metrics';
import type { Slot } from './program/schedule';

const STREAK = 3;

type Outcome = { kind: 'done' } | { kind: 'skipped' } | { kind: 'alt'; id: string };

export type SlotAdvice =
  | { kind: 'make-default'; alt: string; times: number }
  | { kind: 'nudge'; times: number }
  | { kind: 'ask'; times: number }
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

/**
 * `choices` holds hide:<slot> and keep:<slot>:<skips> answers (settings.delayed_swaps).
 */
export function slotAdvice(outcomes: Outcome[], keyLift: boolean, choices: readonly string[] = [], slotId = ''): SlotAdvice | null {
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
  if (choices.includes(`hide:${slotId}`)) {
    // Hidden for 3 sessions, then shown once, and so on (skips 6, 10, 14…).
    return (n - STREAK) % 4 === 3 ? { kind: 'comeback', times: n } : { kind: 'hidden', times: n };
  }
  // "Keep" quiets the question for another 3 skips.
  const kept = Math.max(0, ...choices.filter((c) => c.startsWith(`keep:${slotId}:`)).map((c) => Number(c.split(':')[2]) || 0));
  if (kept && n < kept + STREAK) return null;
  return { kind: 'ask', times: n };
}

export type Insight = { tone: 'good' | 'warn'; text: string };

const fmt1 = (n: number) => Math.abs(n).toFixed(1);

/** Waist change in inches over roughly the last 3 weeks, or null without two readings. */
function waistChange(data: AppData, today: string): number | null {
  const tz = data.settings.timezone;
  const w = data.measurements
    .filter((m) => m.waist_in !== null)
    .map((m) => ({ date: localDateOf(m.measured_at, tz), v: m.waist_in as number }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = w.at(-1);
  if (!last || last.date < addDays(today, -10)) return null;
  const before = [...w].reverse().find((p) => p.date <= addDays(last.date, -14) && p.date >= addDays(last.date, -35));
  return before ? last.v - before.v : null;
}

/**
 * Weekly advice from the weight trend, waist and steps.
 * Target: lose 0.25–0.75 lb a week while lifting, so muscle stays.
 * `foodKcal` is the average logged calories a day over the last week, when there is enough logging.
 */
export function insights(data: AppData, today: string, foodKcal: number | null = null): Insight[] {
  const out: Insight[] = [];
  const avg = rollingAverage(dailyWeights(data.measurements, data.settings.timezone));
  const last = avg.at(-1);
  if (last && last.date >= addDays(today, -7)) {
    const before = [...avg].reverse().find((p) => p.date <= addDays(last.date, -21));
    if (before && before.date >= addDays(last.date, -28)) {
      const perWeek = ((last.avg - before.avg) / Math.max(1, (Date.parse(last.date) - Date.parse(before.date)) / 86_400_000)) * 7;
      const waist = waistChange(data, today);
      const food = foodKcal ? ` You logged about ${Math.round(foodKcal).toLocaleString()} kcal a day.` : '';
      if (perWeek < -1) {
        out.push({ tone: 'warn', text: `Losing ${fmt1(perWeek)} lb a week, faster than ideal. Add 150–200 kcal a day, mostly protein and carbs around workouts, to keep your muscle.` });
      } else if (perWeek < -0.75) {
        out.push({ tone: 'warn', text: `Down ${fmt1(perWeek)} lb a week, a little fast. Add about 150 kcal a day.` });
      } else if (perWeek <= -0.25) {
        out.push({ tone: 'good', text: `On track: down ${fmt1(perWeek)} lb a week over 3 weeks.` });
      } else if (waist !== null && waist <= -0.25) {
        out.push({ tone: 'good', text: `Weight is steady but your waist is down ${fmt1(waist)} in. That is fat loss with muscle gain. Keep going.` });
      } else if (perWeek > 0.25 && waist !== null && waist > 0) {
        out.push({ tone: 'warn', text: `Weight and waist are both up over 3 weeks. Check food first: aim for 2,400 kcal and 160 g protein.${food}` });
      } else {
        out.push({ tone: 'warn', text: `Weight is ${perWeek > 0 ? 'up' : 'down'} ${fmt1(perWeek)} lb a week over 3 weeks.${food} Check food first: trim 100–150 kcal a day, keep protein at 160 g. Add walking only if food is on target.` });
      }
    }
  }
  const week = data.activity.filter((a) => a.date >= addDays(today, -7) && a.date < today && a.steps);
  if (week.length >= 4) {
    const steps = week.reduce((s, a) => s + (a.steps ?? 0), 0) / week.length;
    if (steps < 8000) out.push({ tone: 'warn', text: `Steps averaged ${Math.round(steps).toLocaleString()} this week. A 10–15 minute walk after meals gets you to 8,000.` });
  }
  return out;
}
