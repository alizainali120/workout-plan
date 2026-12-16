-- Fitness tracker schema (FITNESS-SPEC.md section 4).
-- Single owner. Every table carries user_id and is protected by RLS user_id = auth.uid().

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Signups close after the first account. Optionally pin the owner's email.
-- ---------------------------------------------------------------------------
create table private.config (
  singleton boolean primary key default true check (singleton),
  owner_email text
);
insert into private.config (singleton) values (true);
revoke all on private.config from public, anon, authenticated;

create function private.enforce_single_owner() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  pinned text;
begin
  if exists (select 1 from auth.users) then
    raise exception 'Signups are closed' using errcode = 'P0001';
  end if;
  select owner_email into pinned from private.config where singleton;
  if pinned is not null and lower(new.email) <> lower(pinned) then
    raise exception 'Signups are closed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_single_owner() from public, anon, authenticated;

create trigger enforce_single_owner
  before insert on auth.users
  for each row execute function private.enforce_single_owner();

-- ---------------------------------------------------------------------------
-- Program
-- ---------------------------------------------------------------------------
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  program_start_date date not null default '2026-12-16',
  trip_start date not null default '2027-02-05',
  trip_end date not null default '2027-02-07',
  low_recovery_mode boolean not null default false,
  units text not null default 'lb' check (units in ('lb')),
  timezone text not null default 'America/Chicago',
  delayed_swaps text[] not null default '{}',
  inbody_first_due date not null default '2027-01-29',
  updated_at timestamptz not null default now()
);

create table public.exercises (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]+$'),
  name text not null check (length(trim(name)) > 0),
  is_tracked boolean not null default false,
  increment_lb numeric(4,1) not null default 5 check (increment_lb > 0),
  equipment text not null default 'machine'
    check (equipment in ('barbell','dumbbell','machine','cable','bodyweight','kettlebell')),
  form_cue text,
  default_alt_ids text[] not null default '{}',
  start_weight_lb numeric(6,1) check (start_weight_lb >= 0),
  start_note text,
  primary key (user_id, id)
);

create table public.program_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  name text not null,
  kind text not null check (kind in ('lift','cardio','rest')),
  finisher_json jsonb not null default '[]' check (jsonb_typeof(finisher_json) = 'array'),
  abs_json jsonb not null default '[]' check (jsonb_typeof(abs_json) = 'array'),
  primary key (user_id, weekday)
);

create table public.program_exercises (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]+$'),
  weekday smallint not null,
  exercise_id text not null,
  position smallint not null check (position > 0),
  sets smallint not null check (sets between 1 and 10),
  rep_min smallint not null check (rep_min > 0),
  rep_max smallint not null check (rep_max >= rep_min),
  rest_seconds smallint not null check (rest_seconds between 15 and 600),
  active_from_week smallint not null default 1,
  active_to_week smallint,
  swap_key text,
  primary key (user_id, id),
  foreign key (user_id, weekday) references public.program_days(user_id, weekday) on delete cascade,
  foreign key (user_id, exercise_id) references public.exercises(user_id, id) on delete cascade,
  check (active_to_week is null or active_to_week >= active_from_week)
);

-- ---------------------------------------------------------------------------
-- Logging. Clients generate ids so offline writes replay idempotently.
-- ---------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  program_day_id smallint not null check (program_day_id between 1 and 7),
  program_week smallint,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  is_trainer_session boolean not null default false,
  low_recovery boolean not null default false,
  notes text not null default '',
  checklist jsonb not null default '{}' check (jsonb_typeof(checklist) = 'object'),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index sessions_user_date on public.sessions (user_id, date desc);

create table public.set_logs (
  client_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid not null,
  program_exercise_id text not null,
  performed_exercise_id text not null,
  set_number smallint not null check (set_number between 1 and 10),
  weight_lb numeric(6,1) not null check (weight_lb >= 0 and weight_lb <= 2000),
  reps smallint not null check (reps between 0 and 200),
  form_ok boolean not null default true,
  logged_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.sessions(id, user_id) on delete cascade,
  unique (session_id, program_exercise_id, set_number)
);
create index set_logs_user_exercise on public.set_logs (user_id, performed_exercise_id, logged_at desc);

-- ---------------------------------------------------------------------------
-- Body metrics. Scale and InBody never share a series.
-- ---------------------------------------------------------------------------
create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_at timestamptz not null,
  source text not null check (source in ('scale','inbody','manual')),
  weight_lb numeric(6,1) check (weight_lb > 0 and weight_lb < 1000),
  waist_in numeric(5,2) check (waist_in > 0 and waist_in < 100),
  body_fat_pct numeric(5,2) check (body_fat_pct >= 0 and body_fat_pct <= 100),
  skeletal_muscle_lb numeric(6,1) check (skeletal_muscle_lb > 0),
  body_fat_mass_lb numeric(6,1) check (body_fat_mass_lb >= 0),
  bmi numeric(5,2) check (bmi > 0 and bmi < 100),
  raw_json jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, source, measured_at),
  -- Skeletal muscle mass is only meaningful from the InBody.
  check (skeletal_muscle_lb is null or source = 'inbody')
);
create index body_measurements_user_time on public.body_measurements (user_id, measured_at desc);

create table public.activity_daily (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  steps integer check (steps >= 0),
  sleep_hours numeric(4,2) check (sleep_hours >= 0 and sleep_hours <= 24),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Health Auto Export bearer token. Only a SHA-256 hash is stored.
create table public.health_tokens (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Row-level security: owner rows only, on every table.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['settings','exercises','program_days','program_exercises','sessions',
                           'set_logs','body_measurements','activity_daily','health_tokens']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy owner_all on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- The token hash is never readable by the browser; it can only be replaced.
revoke select on public.health_tokens from authenticated;
grant select (user_id, created_at, last_used_at) on public.health_tokens to authenticated;

-- ---------------------------------------------------------------------------
-- Health Auto Export ingestion (service role only): merge fields per reading
-- so weight and body fat arriving separately for one timestamp share a row.
-- ---------------------------------------------------------------------------
create function public.ingest_health(p_user uuid, p_measurements jsonb, p_activity jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m_count int := 0;
  a_count int := 0;
begin
  if jsonb_typeof(p_measurements) <> 'array' or jsonb_typeof(p_activity) <> 'array' then
    raise exception 'invalid payload';
  end if;

  insert into public.body_measurements as b (user_id, measured_at, source, weight_lb, body_fat_pct, raw_json)
  select p_user, (r->>'measured_at')::timestamptz, 'scale',
         (r->>'weight_lb')::numeric, (r->>'body_fat_pct')::numeric,
         jsonb_build_object('via', 'health_auto_export')
  from jsonb_array_elements(p_measurements) r
  on conflict (user_id, source, measured_at) do update
    set weight_lb = coalesce(excluded.weight_lb, b.weight_lb),
        body_fat_pct = coalesce(excluded.body_fat_pct, b.body_fat_pct);
  get diagnostics m_count = row_count;

  insert into public.activity_daily as a (user_id, date, steps, sleep_hours)
  select p_user, (r->>'date')::date, (r->>'steps')::int, (r->>'sleep_hours')::numeric
  from jsonb_array_elements(p_activity) r
  on conflict (user_id, date) do update
    set steps = coalesce(excluded.steps, a.steps),
        sleep_hours = coalesce(excluded.sleep_hours, a.sleep_hours),
        updated_at = now();
  get diagnostics a_count = row_count;

  update public.health_tokens set last_used_at = now() where user_id = p_user;
  return jsonb_build_object('measurements', m_count, 'activity', a_count);
end;
$$;
revoke all on function public.ingest_health(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_health(uuid, jsonb, jsonb) to service_role;
