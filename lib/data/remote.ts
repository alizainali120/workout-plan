'use client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EXERCISES, PROGRAM_DAYS, PROGRAM_EXERCISES } from '../program/data';
import type { ExerciseDef, Program, ProgramDayDef, ProgramExerciseDef, Settings } from '../program/types';
import type { Measurement } from '../metrics';
import type { ScaleRow } from '../import/scale-csv';
import type { ActivityDay, AppData, HealthTokenMeta, ImportSummary, Op, SessionRecord, SetRecord } from './types';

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

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function selectAll<T>(sb: SupabaseClient, table: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await sb.from(table).select('*').order(order).range(from, from + 999)) as T[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

/** Seeds the program on first sign-in. Safe to call repeatedly. */
export async function seedIfNeeded(sb: SupabaseClient): Promise<void> {
  // New exercises (such as travel versions) are added for existing accounts too.
  check(await sb.from('exercises').upsert(EXERCISES, { onConflict: 'user_id,id', ignoreDuplicates: true }));
  const existing = check(await sb.from('settings').select('user_id').maybeSingle());
  if (existing) return;
  check(await sb.from('program_days').upsert(PROGRAM_DAYS, { onConflict: 'user_id,weekday', ignoreDuplicates: true }));
  check(await sb.from('program_exercises').upsert(PROGRAM_EXERCISES, { onConflict: 'user_id,id', ignoreDuplicates: true }));
  check(await sb.from('settings').upsert({}, { onConflict: 'user_id', ignoreDuplicates: true }));
}

export async function loadAll(sb: SupabaseClient): Promise<AppData> {
  const [settingsRow, exercises, days, pes, sessions, sets, measurements, activity, token] = await Promise.all([
    sb.from('settings').select('*').single().then(check),
    selectAll<ExerciseDef>(sb, 'exercises', 'id'),
    selectAll<ProgramDayDef>(sb, 'program_days', 'weekday'),
    selectAll<ProgramExerciseDef>(sb, 'program_exercises', 'id'),
    selectAll<SessionRecord>(sb, 'sessions', 'date'),
    selectAll<SetRecord>(sb, 'set_logs', 'logged_at'),
    selectAll<Measurement>(sb, 'body_measurements', 'measured_at'),
    sb.from('activity_daily').select('date,steps,sleep_hours').order('date', { ascending: false }).limit(120).then(check),
    sb.from('health_tokens').select('created_at,last_used_at').maybeSingle().then(check),
  ]);
  const s = settingsRow as Settings & Record<string, unknown>;
  const program: Program = {
    exercises: Object.fromEntries(
      exercises.map((e) => [e.id, { ...e, increment_lb: Number(e.increment_lb), start_weight_lb: num(e.start_weight_lb) }]),
    ),
    days,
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
    activity: (activity as ActivityDay[]).map((a) => ({ ...a, sleep_hours: num(a.sleep_hours) })),
    healthToken: (token as HealthTokenMeta) ?? null,
  };
}

/** Applies one queued op. Idempotent: replaying it produces the same rows. */
export async function applyOp(sb: SupabaseClient, op: Op): Promise<void> {
  switch (op.kind) {
    case 'session': {
      const { session, sets } = op;
      check(await sb.from('sessions').upsert(session, { onConflict: 'id' }));
      if (sets.length) check(await sb.from('set_logs').upsert(sets, { onConflict: 'client_id' }));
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
  }
}

/** Imports scale rows; duplicates on (source, measured_at) are skipped. */
export async function importScaleRows(sb: SupabaseClient, rows: ScaleRow[]): Promise<{ inserted: number }> {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const res = check(await sb.from('body_measurements')
      .upsert(chunk, { onConflict: 'user_id,source,measured_at', ignoreDuplicates: true })
      .select('id')) as { id: string }[] | null;
    inserted += res?.length ?? 0;
  }
  return { inserted };
}

export type { ImportSummary };
