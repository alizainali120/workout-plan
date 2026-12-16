/**
 * Synthetic data for demo mode (Playwright smoke test, screenshots, local
 * preview without Supabase). None of this is the owner's real data.
 */
import { addDays, todayIn } from '../dates';
import { EXERCISES, PROGRAM_DAYS, PROGRAM_EXERCISES } from '../program/data';
import type { Measurement } from '../metrics';
import { logFrom, STARTERS } from '../food';
import type { AppData, Food, SessionRecord, SetRecord } from './types';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function uuid(n: number): string {
  const hex = n.toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${hex}`;
}

export function demoData(timeZone = 'America/Chicago'): AppData {
  const today = todayIn(timeZone);
  const rand = seeded(42);
  const measurements: Measurement[] = [];
  for (let i = 60; i >= 1; i--) {
    const date = addDays(today, -i);
    measurements.push({
      id: uuid(10_000 + i),
      measured_at: `${date}T13:00:00.000Z`,
      source: 'scale',
      weight_lb: Math.round((181 + i * 0.04 + (rand() - 0.5) * 1.6) * 10) / 10,
      waist_in: null,
      body_fat_pct: Math.round((19 + (rand() - 0.5)) * 10) / 10,
      skeletal_muscle_lb: null,
      body_fat_mass_lb: null,
      bmi: null,
    });
  }
  for (const [i, w] of [[-56, 33.5], [-49, 33.4], [-42, 33.4], [-35, 33.2], [-28, 33.1], [-21, 33.0], [-14, 32.9], [-7, 32.9]] as const) {
    measurements.push({
      id: uuid(20_000 - i), measured_at: `${addDays(today, i)}T14:00:00.000Z`, source: 'manual',
      weight_lb: null, waist_in: w, body_fat_pct: null, skeletal_muscle_lb: null, body_fat_mass_lb: null, bmi: null,
    });
  }
  for (const [i, bf, smm] of [[-70, 18.2, 80.1], [-28, 17.6, 80.9]] as const) {
    measurements.push({
      id: uuid(30_000 - i), measured_at: `${addDays(today, i)}T15:00:00.000Z`, source: 'inbody',
      weight_lb: 180, waist_in: null, body_fat_pct: bf, skeletal_muscle_lb: smm, body_fat_mass_lb: 32.4, bmi: 25.1,
    });
  }

  // Three weeks of synthetic history so prefills and charts have something to show.
  const sessions: SessionRecord[] = [];
  const sets: SetRecord[] = [];
  let n = 1;
  for (let week = 3; week >= 1; week--) {
    for (const weekday of [1, 2, 4, 5, 6]) {
      const date = addDays(today, -week * 7 + (weekday - 3));
      if (date >= today) continue;
      const id = uuid(n++);
      sessions.push({
        id, date, program_day_id: weekday, program_week: null, started_at: `${date}T23:00:00.000Z`,
        finished_at: `${date}T23:59:00.000Z`, is_trainer_session: false, low_recovery: false, notes: '', checklist: {}, updated_at: `${date}T23:59:00.000Z`,
      });
      for (const pe of PROGRAM_EXERCISES.filter((p) => p.weekday === weekday && p.active_from_week === 1)) {
        const ex = EXERCISES.find((e) => e.id === pe.exercise_id)!;
        const base = (ex.start_weight_lb ?? 50) + (3 - week) * ex.increment_lb;
        for (let s = 1; s <= pe.sets; s++) {
          sets.push({
            client_id: uuid(1_000_000 + n * 100 + pe.position * 10 + s), session_id: id, program_exercise_id: pe.id,
            performed_exercise_id: ex.id, set_number: s, weight_lb: base, reps: Math.max(pe.rep_min, pe.rep_max - s + 1),
            form_ok: true, logged_at: `${date}T23:${10 + pe.position * 5 + s}:00.000Z`,
          });
        }
      }
    }
  }

  const foods: Food[] = STARTERS.map((f, i) => ({ ...f, id: uuid(800000 + i), estimate: false, archived: false, updated_at: '' }));

  return {
    settings: {
      program_start_date: addDays(today, -20),
      trip_start: addDays(today, 50),
      trip_end: addDays(today, 52),
      low_recovery_mode: false,
      units: 'lb',
      timezone: timeZone,
      delayed_swaps: [],
      inbody_first_due: addDays(today, 30),
    },
    program: {
      exercises: Object.fromEntries(EXERCISES.map((e) => [e.id, e])),
      days: PROGRAM_DAYS,
      programExercises: PROGRAM_EXERCISES,
    },
    sessions,
    sets,
    measurements,
    activity: Array.from({ length: 14 }, (_, i) => ({
      date: addDays(today, -i - 1), steps: 6000 + Math.round(rand() * 5000), sleep_hours: Math.round((6.5 + rand() * 1.5) * 10) / 10,
    })),
    foods,
    foodLogs: Array.from({ length: 5 }, (_, d) => [0, 2, 3, 4].map((i) => ({ ...logFrom(foods[i], 1, addDays(today, -d - 1)), id: uuid(900000 + d * 10 + i) }))).flat(),
    healthToken: null,
  };
}
