-- Plan review (December 2026) and food logging.

-- Upper A trades triceps pushdown for a seated cable row; Upper B rows with one arm.
-- The app seeds new program rows itself but never overwrites existing ones, so changed rows are fixed here.
delete from public.program_exercises where id = 'mon-pushdown';
update public.program_exercises set exercise_id = 'one-arm-db-row' where id = 'thu-row';
update public.exercises set default_alt_ids = '{seated-cable-row,chest-supported-row}' where id = 'one-arm-db-row';
update public.program_days set name = 'Upper A: chest, shoulders and back'
  where weekday = 1 and name = 'Upper A: chest and shoulders';

-- ---------------------------------------------------------------------------
-- Food: a personal dictionary of foods, and what was eaten each day.
-- A log stores its own totals, so editing a food later never rewrites history.
-- ---------------------------------------------------------------------------
create table public.foods (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  serving text not null default '1 serving' check (length(serving) <= 60),
  kcal numeric(6,1) not null check (kcal >= 0 and kcal < 10000),
  protein_g numeric(5,1) not null default 0 check (protein_g >= 0 and protein_g < 1000),
  carbs_g numeric(5,1) not null default 0 check (carbs_g >= 0 and carbs_g < 1000),
  fat_g numeric(5,1) not null default 0 check (fat_g >= 0 and fat_g < 1000),
  -- An estimate (restaurant food, a guess) rather than a label.
  estimate boolean not null default false,
  archived boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.food_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  logged_at timestamptz not null default now(),
  -- No foreign key: a log outlives the food it came from.
  food_id uuid,
  name text not null check (length(trim(name)) between 1 and 120),
  servings numeric(5,2) not null default 1 check (servings > 0 and servings < 100),
  kcal numeric(7,1) not null check (kcal >= 0 and kcal < 50000),
  protein_g numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,1) not null default 0 check (fat_g >= 0),
  updated_at timestamptz not null default now()
);
create index food_logs_user_date on public.food_logs (user_id, date);

do $$
declare t text;
begin
  foreach t in array array['foods','food_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy owner_all on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
