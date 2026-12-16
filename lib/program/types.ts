export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'kettlebell';

export type ExerciseDef = {
  id: string;
  name: string;
  is_tracked: boolean;
  increment_lb: number;
  equipment: Equipment;
  form_cue: string | null;
  default_alt_ids: string[];
  start_weight_lb: number | null;
  start_note: string | null;
};

export type FinisherItem = {
  id: string;
  kind: 'walk' | 'hiit' | 'run';
  minutes: number | string;
  incline?: string;
  easy?: boolean;
  optional?: boolean;
  detail?: string;
  /** Overrides the generated title, e.g. "Cindy". */
  title?: string;
  /** Not prescribed before this program week. */
  from_week?: number;
  /** Walk length before week 3, when it replaces a later HIIT block. */
  early_minutes?: number | string;
};

export type AbsItem = { id: string; label: string };

export type ProgramDayDef = {
  weekday: number;
  name: string;
  kind: 'lift' | 'cardio' | 'rest';
  finisher_json: FinisherItem[];
  abs_json: AbsItem[];
};

export type ProgramExerciseDef = {
  id: string;
  weekday: number;
  exercise_id: string;
  position: number;
  sets: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
  active_from_week: number;
  active_to_week: number | null;
  swap_key: string | null;
};

export type Settings = {
  program_start_date: string;
  trip_start: string;
  trip_end: string;
  /** Travel mode: hotel-friendly exercises. The column name is historical. */
  low_recovery_mode: boolean;
  units: 'lb';
  timezone: string;
  delayed_swaps: string[];
  inbody_first_due: string;
};

export type Program = {
  exercises: Record<string, ExerciseDef>;
  days: ProgramDayDef[];
  programExercises: ProgramExerciseDef[];
};
