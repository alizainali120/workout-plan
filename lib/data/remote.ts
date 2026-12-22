'use client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EXERCISES, PROGRAM_DAYS, PROGRAM_EXERCISES } from '../program/data';
import type { ExerciseDef, Program, ProgramDayDef, ProgramExerciseDef, Settings } from '../program/types';
import type { Measurement } from '../metrics';
import type { ActivityDay, AppData, Food, FoodLog, HealthTokenMeta, Op, SessionRecord, SetRecord } from './types';

/** Thrown when the request never reached the server; the op stays queued. */
export class OfflineError extends Error {}

function check<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    const msg = res.error.message || '';
    if (/fetch|network|Failed to fetch|Load failed/i.test(msg)) throw new OfflineError(msg);
    throw new Error(msg);
  }
  return res.data;
}

/** Reads a table that may not exist yet (migration not applied): empty instead of failing. */
async function optional<T>(p: Promise<T[]>): Promise<T[]> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof OfflineError) throw e;
    return [];
  }
}

const FOOD_DAYS = 120;

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function selectAll<T>(sb: SupabaseClient, table: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await sb.from(table).select('*').order(order).range(from, from + 999)) as T[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

const LEGACY_NAMES = ['Cardio or rest', 'Rest, or easy run'];

/** Seeds the program on first sign-in. Safe to call repeatedly. */
export async function seedIfNeeded(sb: SupabaseClient): Promise<void> {
  // New exercises (such as travel versions) are added for existing accounts too.
  check(await sb.from('exercises').upsert(EXERCISES, { onConflict: 'user_id,id', ignoreDuplicates: true }));
  // New workouts (such as Home) too. Skipped until the database allows their ids.
  try {
    check(await sb.from('program_days').upsert(PROGRAM_DAYS, { onConflict: 'user_id,weekday', ignoreDuplicates: true }));
    check(await sb.from('program_exercises').upsert(PROGRAM_EXERCISES, { onConflict: 'user_id,id', ignoreDuplicates: true }));
  } catch (e) {
    if (e instanceof OfflineError) throw e;
    check(await sb.from('program_days').upsert(PROGRAM_DAYS.filter((d) => d.weekday <= 7), { onConflict: 'user_id,weekday', ignoreDuplicates: true }));
    check(await sb.from('program_exercises').upsert(PROGRAM_EXERCISES.filter((p) => p.weekday <= 7), { onConflict: 'user_id,id', ignoreDuplicates: true }));
  }
  check(await sb.from('settings').upsert({}, { onConflict: 'user_id', ignoreDuplicates: true }));
}

export async function loadAll(sb: SupabaseClient): Promise<AppData> {
  const since = new Date(Date.now() - FOOD_DAYS * 86_400_000).toISOString().slice(0, 10);
  const [settingsRow, exercises, days, pes, sessions, sets, measurements, activity, token, foods, foodLogs] = await Promise.all([
    sb.from('settings').select('*').single().then(check),
    selectAll<ExerciseDef>(sb, 'exercises', 'id'),
    selectAll<ProgramDayDef>(sb, 'program_days', 'weekday'),
    selectAll<ProgramExerciseDef>(sb, 'program_exercises', 'id'),
    selectAll<SessionRecord>(sb, 'sessions', 'date'),
    selectAll<SetRecord>(sb, 'set_logs', 'logged_at'),
    selectAll<Measurement>(sb, 'body_measurements', 'measured_at'),
    sb.from('activity_daily').select('*').order('date', { ascending: false }).limit(120).then(check),
    sb.from('health_tokens').select('created_at,last_used_at').maybeSingle().then(check),
    optional(selectAll<Food>(sb, 'foods', 'name')),
    optional(sb.from('food_logs').select('*').gte('date', since).order('logged_at').limit(5000).then(check) as Promise<FoodLog[]>),
  ]);
  const s = settingsRow as Settings & Record<string, unknown>;
  const program: Program = {
    exercises: Object.fromEntries(
      exercises.map((e) => [e.id, { ...e, increment_lb: Number(e.increment_lb), start_weight_lb: num(e.start_weight_lb) }]),
    ),
    // Checklists come from the code; names you set are kept, old default names are updated.
    days: days.map((d) => {
      const def = PROGRAM_DAYS.find((x) => x.weekday === d.weekday);
      if (!def) return d;
      return { ...d, kind: def.kind, finisher_json: def.finisher_json, abs_json: def.abs_json, name: LEGACY_NAMES.includes(d.name) ? def.name : d.name };
    }),
    programExercises: pes,
  };
  return {
    settings: {
      program_start_date: s.program_start_date,
      trip_start: s.trip_start,
      trip_end: s.trip_end,
      low_recovery_mode: s.low_recovery_mode,
      units: 'lb',
      timezone: s.timezone,
      delayed_swaps: s.delayed_swaps ?? [],
      inbody_first_due: s.inbody_first_due,
    },
    program,
    sessions,
    sets: sets.map((x) => ({ ...x, weight_lb: Number(x.weight_lb) })),
    measurements: measurements.map((m) => ({
      ...m,
      weight_lb: num(m.weight_lb), waist_in: num(m.waist_in), body_fat_pct: num(m.body_fat_pct),
      skeletal_muscle_lb: num(m.skeletal_muscle_lb), body_fat_mass_lb: num(m.body_fat_mass_lb), bmi: num(m.bmi),
    })),
    activity: (activity as ActivityDay[]).map((a) => ({ date: a.date, steps: a.steps, sleep_hours: num(a.sleep_hours), active_kcal: num(a.active_kcal) })),
    foods: foods.map((f) => ({ ...f, kcal: Number(f.kcal), protein_g: Number(f.protein_g), carbs_g: Number(f.carbs_g), fat_g: Number(f.fat_g) })),
    foodLogs: foodLogs.map((l) => ({
      ...l, servings: Number(l.servings), kcal: Number(l.kcal), protein_g: Number(l.protein_g), carbs_g: Number(l.carbs_g), fat_g: Number(l.fat_g),
    })),
    healthToken: (token as HealthTokenMeta) ?? null,
  };
}

/**
 * Rows read back from the server carry user_id; rows made on the phone do not.
 * Sent together in one upsert, PostgREST writes NULL for the missing user_id
 * (instead of the auth.uid() default), which row-level security rejects. The
 * database fills in user_id itself, so it is never sent.
 */
export function withoutOwner<T extends object>(row: T): Omit<T, 'user_id'> {
  const { user_id: _owner, ...rest } = row as T & { user_id?: unknown };
  void _owner;
  return rest;
}

/** Applies one queued op. Idempotent: replaying it produces the same rows. */
export async function applyOp(sb: SupabaseClient, op: Op): Promise<void> {
  switch (op.kind) {
    case 'session': {
      const { session, sets } = op;
      check(await sb.from('sessions').upsert(withoutOwner(session), { onConflict: 'id' }));
      if (sets.length) check(await sb.from('set_logs').upsert(sets.map(withoutOwner), { onConflict: 'client_id', defaultToNull: false }));
      // Remove sets that were un-ticked since the last sync.
      let del = sb.from('set_logs').delete().eq('session_id', session.id);
      if (sets.length) del = del.not('client_id', 'in', `(${sets.map((s) => s.client_id).join(',')})`);
      check(await del);
      return;
    }
    case 'delete-session':
      check(await sb.from('sessions').delete().eq('id', op.id));
      return;
    case 'measurement': {
      const { id, measured_at, source, weight_lb, waist_in, body_fat_pct, skeletal_muscle_lb, body_fat_mass_lb, bmi } = op.row;
      check(await sb.from('body_measurements').upsert(
        { id, measured_at, source, weight_lb, waist_in, body_fat_pct, skeletal_muscle_lb, body_fat_mass_lb, bmi },
        { onConflict: 'id' },
      ));
      return;
    }
    case 'delete-measurement':
      check(await sb.from('body_measurements').delete().eq('id', op.id));
      return;
    case 'settings':
      check(await sb.from('settings').update({ ...op.patch, updated_at: new Date().toISOString() }).not('user_id', 'is', null));
      return;
    case 'exercise-start':
      check(await sb.from('exercises').update({ start_weight_lb: op.start_weight_lb }).eq('id', op.id));
      return;
    case 'day-name':
      check(await sb.from('program_days').update({ name: op.name }).eq('weekday', op.id));
      return;
    case 'exercise': {
      const { id, name, equipment, increment_lb, start_weight_lb, default_alt_ids, form_cue, is_tracked, start_note } = op.row;
      check(await sb.from('exercises').upsert(
        { id, name, equipment, increment_lb, start_weight_lb, default_alt_ids, form_cue, is_tracked, start_note },
        { onConflict: 'user_id,id' },
      ));
      return;
    }
    case 'food':
      check(await sb.from('foods').upsert(withoutOwner(op.row), { onConflict: 'id' }));
      return;
    case 'food-log':
      check(await sb.from('food_logs').upsert(withoutOwner(op.row), { onConflict: 'id' }));
      return;
    case 'delete-food-log':
      check(await sb.from('food_logs').delete().eq('id', op.id));
      return;
    case 'slot-exercise':
      check(await sb.from('program_exercises').update({ exercise_id: op.exercise_id }).eq('id', op.id));
      return;
  }
}

