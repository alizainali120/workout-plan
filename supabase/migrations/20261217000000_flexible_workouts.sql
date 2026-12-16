-- Workouts are no longer tied to weekdays: allow ids beyond 7 so extra
-- workouts (such as the home bodyweight workout, id 8) can be added.
alter table public.program_days drop constraint program_days_weekday_check;
alter table public.program_days add constraint program_days_weekday_check check (weekday between 1 and 20);
alter table public.sessions drop constraint sessions_program_day_id_check;
alter table public.sessions add constraint sessions_program_day_id_check check (program_day_id between 1 and 20);
