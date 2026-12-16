import type { Measurement } from '../metrics';
import type { Program, Settings } from '../program/types';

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
  /** Finisher/abs items ticked, keyed by item id. */
  checklist: Record<string, boolean>;
  updated_at: string;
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

export type ActivityDay = { date: string; steps: number | null; sleep_hours: number | null };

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
  | { kind: 'exercise-start'; key: string; id: string; start_weight_lb: number | null };

export type ImportSummary = { total: number; inserted: number; duplicates: number; invalid: number };
