-- Daily active calories from Apple Health (Active Energy), sent by the Shortcut.
alter table public.activity_daily
  add column active_kcal integer check (active_kcal >= 0 and active_kcal < 20000);
