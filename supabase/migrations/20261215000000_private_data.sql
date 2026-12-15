-- Local migration only. Apply after creating the invited owner; no owner is seeded.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- A singleton provisioned by an administrator, never by a browser client.
create table private.owner_access (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
alter table private.owner_access enable row level security;
revoke all on private.owner_access from public, anon, authenticated;
create function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.owner_access where user_id = (select auth.uid())) $$;
revoke all on function private.is_owner() from public;
grant execute on function private.is_owner() to authenticated;

create table public.program_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version > 0),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  created_at timestamptz not null default now(),
  unique(owner_id, version), unique(id, owner_id)
);
create table public.workout_sessions (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid,
  local_date date not null,
  timezone text not null,
  prescription jsonb not null check (jsonb_typeof(prescription) = 'object'),
  status text not null check (status in ('in_progress','completed','abandoned')),
  trainer_led boolean not null default false,
  notes text not null default '',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  rest_end_at timestamptz,
  unique(id,owner_id),
  foreign key(template_id,owner_id) references public.program_templates(id,owner_id)
);
create table public.session_exercises (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  position integer not null check (position >= 0),
  exercise_name text not null check (length(trim(exercise_name)) > 0),
  equipment text not null default '',
  machine_setting text not null default '',
  prescription jsonb not null check (jsonb_typeof(prescription) = 'object'),
  notes text not null default '',
  skipped boolean not null default false,
  good_form boolean,
  unique(id,owner_id), unique(session_id,position),
  foreign key(session_id,owner_id) references public.workout_sessions(id,owner_id) on delete cascade
);
create table public.workout_sets (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null,
  position integer not null check (position >= 0),
  set_type text not null check (set_type in ('warmup','working')),
  weight_lb numeric check (weight_lb >= 0),
  reps integer check (reps >= 0),
  seconds numeric check (seconds >= 0),
  rir numeric check (rir >= 0),
  completed boolean not null default false,
  unique(exercise_id,set_type,position),
  foreign key(exercise_id,owner_id) references public.session_exercises(id,owner_id) on delete cascade
);
create table public.cardio_logs (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  minutes numeric check (minutes >= 0),
  pace text not null default '',
  incline_percent numeric,
  notes text not null default '',
  foreign key(session_id,owner_id) references public.workout_sessions(id,owner_id) on delete cascade
);
create table public.measurements (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  observed_at timestamptz not null,
  local_date date not null,
  timezone text not null,
  metric text not null check (length(trim(metric)) > 0),
  value numeric not null check (value >= 0),
  unit text not null,
  source text not null,
  source_id text,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  unique(owner_id,fingerprint)
);
create table public.sync_operations (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  operation_type text not null,
  status text not null check (status in ('pending','applied','conflict','failed')),
  created_at timestamptz not null default now(),
  unique(id,owner_id)
);
create index workout_sessions_owner_date on public.workout_sessions(owner_id,local_date desc);
create index session_exercises_owner_session on public.session_exercises(owner_id,session_id);
create index workout_sets_owner_exercise on public.workout_sets(owner_id,exercise_id);
create index cardio_logs_owner_session on public.cardio_logs(owner_id,session_id);
create index measurements_owner_metric_date on public.measurements(owner_id,metric,local_date desc);
create index sync_operations_owner_status on public.sync_operations(owner_id,status);

do $$
declare tab text;
begin
  foreach tab in array array['program_templates','workout_sessions','session_exercises','workout_sets','cardio_logs','measurements','sync_operations'] loop
    execute format('alter table public.%I enable row level security',tab);
    execute format('revoke all on public.%I from public, anon, authenticated',tab);
    execute format('grant select, insert, update, delete on public.%I to authenticated',tab);
    execute format('create policy owner_only on public.%I for all to authenticated using ((select private.is_owner()) and owner_id = (select auth.uid())) with check ((select private.is_owner()) and owner_id = (select auth.uid()))',tab);
  end loop;
end $$;
