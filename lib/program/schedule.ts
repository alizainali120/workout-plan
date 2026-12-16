import { daysBetween, mondayOf } from '../dates';
import { SCHEDULED_CHANGES, TRAVEL_SWAP } from './data';
import type { FinisherItem, Program, ProgramDayDef, ProgramExerciseDef, Settings } from './types';

/**
 * Program week for a date. Weeks run Monday to Sunday; week 1 is the
 * (possibly partial) week containing the start date. Before the start the
 * week is 0, which behaves like week 1 for prescriptions.
 */
export function programWeek(date: string, startDate: string): number {
  const diff = daysBetween(mondayOf(startDate), mondayOf(date));
  return diff < 0 ? 0 : Math.floor(diff / 7) + 1;
}

/**
 * A planned new lift switches in only once its week has come and you have
 * said yes (stored as ok:<key> in settings.delayed_swaps, which holds choices).
 */
export function isSwapActive(swapKey: string, week: number, choices: readonly string[]): boolean {
  const change = SCHEDULED_CHANGES.find((c) => c.key === swapKey);
  if (!change) return true;
  return week >= change.week && choices.includes(`ok:${swapKey}`);
}

function slotActive(pe: ProgramExerciseDef, week: number, delayed: readonly string[]): boolean {
  const w = Math.max(week, 1);
  if (pe.swap_key) {
    const swapped = isSwapActive(pe.swap_key, w, delayed);
    // The replacement row starts at the swap week; the original ends just before it.
    return pe.active_to_week === null ? swapped : !swapped;
  }
  return w >= pe.active_from_week && (pe.active_to_week === null || w <= pe.active_to_week);
}

export function isLiftDay(program: Program, weekday: number): boolean {
  return program.days.find((d) => d.weekday === weekday)?.kind === 'lift';
}

export type Slot = ProgramExerciseDef & { sets: number };

/**
 * The exercises to do on a weekday in a program week, in order. In travel mode
 * (stored as low_recovery_mode) each one becomes its dumbbell or bodyweight version.
 */
export function slotsFor(program: Program, weekday: number, week: number, settings: Pick<Settings, 'delayed_swaps' | 'low_recovery_mode'>): Slot[] {
  return program.programExercises
    .filter((pe) => pe.weekday === weekday && slotActive(pe, week, settings.delayed_swaps))
    .sort((a, b) => a.position - b.position)
    .map((pe) => {
      const travel = settings.low_recovery_mode ? TRAVEL_SWAP[pe.exercise_id] : undefined;
      return travel && program.exercises[travel] ? { ...pe, exercise_id: travel } : pe;
    });
}

export type FinisherView = { id: string; kind: 'walk' | 'run' | 'hiit'; easy?: boolean; title: string; detail?: string; optional?: boolean };

/** Finisher text for the week, honoring travel mode, from_week and the shorter early walks. */
export function finishersFor(day: ProgramDayDef, week: number, travel: boolean): FinisherView[] {
  const items: FinisherView[] = [];
  for (const f of day.finisher_json as FinisherItem[]) {
    if (f.from_week && Math.max(week, 1) < f.from_week) continue;
    const minutes = f.early_minutes && Math.max(week, 1) < 3 ? f.early_minutes : f.minutes;
    if (f.kind === 'hiit') {
      if (f.title) {
        items.push({ id: f.id, kind: 'hiit', title: f.title, detail: f.detail });
        continue;
      }
      if (travel) {
        items.push({ id: f.id, kind: 'hiit', title: `HIIT ${f.minutes} min`, detail: `${f.minutes} rounds of 30 seconds hard, 30 seconds easy. Treadmill or bike if there is one; otherwise high knees, jumping jacks or burpees.` });
        continue;
      }
      const detail = f.detail;
      items.push({ id: f.id, kind: 'hiit', title: `HIIT ${f.minutes} min`, detail });
    } else if (f.kind === 'walk') {
      const incline = f.incline ?? '8–12%';
      items.push({
        id: f.id,
        kind: 'walk',
        easy: f.easy || !!f.incline,
        title: `${f.easy ? 'Easy walk' : 'Incline walk'} ${minutes} min`,
        detail: travel
          ? `Treadmill at ${incline} if the hotel has one; otherwise walk outside or take the stairs.`
          : f.easy ? 'Easy pace, little or no incline.' : f.incline ? `${incline} at an easy pace; your legs already worked today.` : `${incline} at 2.8–3.5 mph. No holding the rails.`,
        optional: f.optional,
      });
    } else {
      items.push({ id: f.id, kind: 'run', title: `Easy run ${f.minutes} min`, detail: f.detail, optional: f.optional });
    }
  }
  return items;
}

/** Changes that take effect this week (or a delayed one released this week). */
/** New lifts that are due and not yet accepted; "Not yet" hides one until next week. */
export function pendingChanges(week: number, choices: readonly string[]) {
  return SCHEDULED_CHANGES.filter((c) => week >= c.week && !choices.includes(`ok:${c.key}`) && !choices.includes(`later:${c.key}:${week}`));
}

/** Changes whose week has arrived; the owner can delay them. */
export function dueChanges(week: number) {
  return SCHEDULED_CHANGES.filter((c) => week >= c.week);
}
