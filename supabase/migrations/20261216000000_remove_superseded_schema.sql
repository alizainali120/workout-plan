-- Removes the earlier prototype schema (applied 2026-12-15, never held data)
-- before the fitness schema in the next migration replaces it.

drop table if exists
  public.workout_sets, public.session_exercises, public.cardio_logs, public.workout_sessions,
  public.program_templates, public.measurement_review_flags, public.measurements, public.sync_operations,
  private.health_device_tokens, private.health_ip_limits, private.manual_measurement_requests,
  private.measurement_aliases, private.measurement_tombstones, private.owner_access
  cascade;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('is_owner', 'valid_program_shape'))
       or (n.nspname = 'public' and p.proname in (
         'add_manual_measurement', 'apply_workout_session', 'authorize_health_request', 'delete_measurement',
         'edit_measurement', 'health_device_status', 'import_vesync_measurements', 'ingest_health_readings',
         'is_current_owner', 'revoke_health_device_token', 'rotate_health_device_token', 'save_program_version',
         'seed_default_program'))
  loop
    execute format('drop function if exists %s cascade', f.sig);
  end loop;
end $$;
