/**
 * Double progression (FITNESS-SPEC.md section 3). Loads are always the total
 * including the bar (or the number on one dumbbell); never per side.
 */

export type LoggedSet = { weight_lb: number; reps: number; form_ok: boolean };
export type Effort = 'easy' | 'right' | 'hard';
export type PastSession = { date: string; sets: LoggedSet[]; effort?: Effort };

export type Suggestion = {
  kind: 'increase' | 'decrease' | 'hold' | 'start' | 'none';
  weight_lb: number | null;
  reps: number;
  reason: string;
};

/** `assisted`: the logged weight is the machine's help, so progress means less of it. */
type Prescription = { sets: number; rep_min: number; rep_max: number; increment_lb: number; assisted?: boolean };

export function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Converts a per-side plate load on a barbell to the total that is stored. */
export function totalFromPerSide(perSideLb: number, barLb = 45): number {
  return barLb + 2 * perSideLb;
}

/** Plates per side for a barbell total, for display only. */
export function perSideFromTotal(totalLb: number, barLb = 45): number {
  return Math.max(0, (totalLb - barLb) / 2);
}

function workingWeight(s: PastSession): number {
  return Math.max(...s.sets.map((x) => x.weight_lb));
}

function totalReps(s: PastSession): number {
  return s.sets.reduce((sum, x) => sum + x.reps, 0);
}

/**
 * Suggests the next load. `history` is newest first and contains only
 * completed sessions of the same exercise.
 */
export function suggest(history: PastSession[], p: Prescription, startWeight: number | null): Suggestion {
  const sessions = history.filter((s) => s.sets.length > 0);
  if (sessions.length === 0) {
    if (startWeight === null) return { kind: 'none', weight_lb: null, reps: p.rep_min, reason: 'First session sets the baseline.' };
    return { kind: 'start', weight_lb: startWeight, reps: p.rep_min, reason: 'Starting weight. Adjust it if it feels wrong.' };
  }

  const [last, prev, prev2] = sessions;
  const weight = workingWeight(last);
  const allTop = last.sets.length >= p.sets && last.sets.every((x) => x.reps >= p.rep_max);
  const formGood = last.sets.every((x) => x.form_ok);

  // Bodyweight moves progress by reps, not load.
  if (p.increment_lb === 0) {
    return allTop
      ? { kind: 'increase', weight_lb: weight, reps: p.rep_max, reason: `Every set hit ${p.rep_max}: add a rep or two, or slow the lowering.` }
      : { kind: 'hold', weight_lb: weight, reps: p.rep_min, reason: `Beat last time: aim for more reps, up to ${p.rep_max}.` };
  }

  if (allTop && formGood && last.effort === 'hard') {
    return { kind: 'hold', weight_lb: weight, reps: p.rep_max, reason: `You hit ${p.rep_max} on every set but it felt hard: same weight once more, then go up.` };
  }

  if (allTop && formGood) {
    if (p.assisted) {
      return {
        kind: 'increase',
        weight_lb: Math.max(0, weight - p.increment_lb),
        reps: p.rep_min,
        reason: `Every set hit ${p.rep_max}: take ${p.increment_lb} lb of assistance off and start back at ${p.rep_min} reps.`,
      };
    }
    return {
      kind: 'increase',
      weight_lb: weight + p.increment_lb,
      reps: p.rep_min,
      reason: `Every set hit ${p.rep_max} with good form: add ${p.increment_lb} lb and start back at ${p.rep_min} reps.`,
    };
  }

  // Reps fell on the same load two sessions in a row → suggest a 5–10% drop.
  if (prev && prev2) {
    const sameLoad = workingWeight(prev) === weight && workingWeight(prev2) === weight;
    if (sameLoad && totalReps(prev) < totalReps(prev2) && totalReps(last) < totalReps(prev)) {
      const step = p.increment_lb;
      if (p.assisted) {
        return { kind: 'decrease', weight_lb: weight + step, reps: p.rep_min, reason: `Reps dropped two sessions in a row: add ${step} lb of assistance and rebuild.` };
      }
      let target = Math.floor((weight * 0.95) / step) * step;
      if (target < weight * 0.9) target = Math.ceil((weight * 0.9) / step) * step;
      if (target >= weight) target = weight - step;
      return {
        kind: 'decrease',
        weight_lb: Math.max(0, target),
        reps: p.rep_min,
        reason: 'Reps dropped two sessions in a row: take 5 to 10% off and rebuild.',
      };
    }
  }

  const reason = allTop && !formGood
    ? 'Top of the range, but form was flagged: keep the weight until it feels clean.'
    : `Keep ${weight} lb and add reps toward ${p.rep_max}.`;
  return { kind: 'hold', weight_lb: weight, reps: p.rep_min, reason };
}
