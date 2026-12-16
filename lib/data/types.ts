import type { Measurement } from '../metrics';
import type { ExerciseDef, Program, Settings } from '../program/types';

export type SessionRecord = {
  id: string;
  date: string;
  program_day_id: number;
  program_week: number | null;
  started_at: string;
  finished_at: string | null;
  is_trainer_session: boolean;
  low_recovery: boolean;
  notes: string;
  /**
   * Items ticked, keyed by item id; also extra:<exercise>, skip:<slot> and
   * log:<item> (what you did for a cardio item).
   */
  checklist: Record<string, boolean | CardioLog>;
  updated_at: string;
};

export type CardioLog = {
  kind: 'walk' | 'run' | 'hiit' | 'other';
  minutes?: number | null;
  incline?: number | null;
  mph?: number | null;
  rounds?: number | null;
  /** An easy recovery walk; not used for incline advice. */
  easy?: boolean;
};

export type SetRecord = {
  client_id: string;
  session_id: string;
  program_exercise_id: string;
  performed_exercise_id: string;
  set_number: number;
  weight_lb: number;
  reps: number;
  form_ok: boolean;
  logged_at: string;
};

export type ActivityDay = { date: string; steps: number | null; sleep_hours: number | null; active_kcal?: number | null };

export type HealthTokenMeta = { created_at: string; last_used_at: string | null } | null;

export type AppData = {
  settings: Settings;
  program: Program;
  sessions: SessionRecord[];
  sets: SetRecord[];
  measurements: Measurement[];
  activity: ActivityDay[];
  healthToken: HealthTokenMeta;
};

/** Pending writes. Every op is idempotent so replaying after a dropped connection is safe. */
export type Op =
  | { kind: 'session'; key: string; session: SessionRecord; sets: SetRecord[] }
  | { kind: 'delete-session'; key: string; id: string }
  | { kind: 'measurement'; key: string; row: Measurement & { id: string } }
  | { kind: 'delete-measurement'; key: string; id: string }
  | { kind: 'settings'; key: string; patch: Partial<Settings> }
  | { kind: 'exercise-start'; key: string; id: string; start_weight_lb: number | null }
  | { kind: 'slot-exercise'; key: string; id: string; exercise_id: string }
  | { kind: 'day-name'; key: string; id: number; name: string }
  | { kind: 'exercise'; key: string; row: ExerciseDef };

