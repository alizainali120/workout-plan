-- Atomic session write primitive. Not yet wired into the app.
-- Bound numeric values so Postgres numeric NaN / Infinity cannot pass a >= 0 check.
alter table public.workout_sets add constraint bounded_weight check (weight_lb is null or weight_lb <= 1000000);
alter table public.workout_sets add constraint bounded_reps check (reps is null or reps <= 1000000);
alter table public.workout_sets add constraint bounded_seconds check (seconds is null or seconds <= 1000000);
alter table public.workout_sets add constraint bounded_rir check (rir is null or rir <= 1000000);
alter table public.workout_sessions add column revision bigint not null default 1 check (revision > 0);
alter table public.sync_operations add column request jsonb;
alter table public.sync_operations add column result jsonb;
-- Clients cannot manufacture successful receipts. The RPC below owns this ledger.
revoke insert, update, delete on public.sync_operations from authenticated;
revoke insert, update, delete on public.workout_sessions from authenticated;

create function public.apply_workout_session(
  p_operation_id uuid, p_session_id uuid, p_base_revision bigint, p_document jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  request_body jsonb;
  previous public.sync_operations%rowtype;
  current_revision bigint;
  result_body jsonb;
  rows_written integer;
  exercise_row jsonb;
  set_row jsonb;
  exercise_position integer;
  set_position integer;
  exercise_id uuid;
  set_kind text;
  set_array jsonb;
begin
  if actor is null or not (select private.is_owner()) then
    raise exception using errcode = '42501', message = 'not_authorized';
  end if;
  if p_operation_id is null or p_session_id is null or
     (p_base_revision is not null and p_base_revision < 1) or
     p_document is null or octet_length(p_document::text) > 65536 or jsonb_typeof(p_document) <> 'object' or
     jsonb_typeof(p_document->'prescription') is distinct from 'object' or
     jsonb_typeof(p_document->'local_date') is distinct from 'string' or
     jsonb_typeof(p_document->'timezone') is distinct from 'string' or
     jsonb_typeof(p_document->'status') is distinct from 'string' or
     (p_document->>'status') not in ('in_progress','completed','abandoned') or
     length(p_document->>'timezone') > 128 or
     not exists (select 1 from pg_catalog.pg_timezone_names where name = p_document->>'timezone') or
     (p_document ? 'trainer_led' and jsonb_typeof(p_document->'trainer_led') <> 'boolean') or
     (p_document ? 'notes' and (jsonb_typeof(p_document->'notes') <> 'string' or length(p_document->>'notes') > 10000)) then
    raise exception using errcode = '22023', message = 'invalid_session';
  end if;
  request_body := jsonb_build_object('session_id',p_session_id,'base_revision',p_base_revision,'document',p_document);
  insert into public.sync_operations(id,owner_id,entity_type,entity_id,operation_type,status,request)
    values(p_operation_id,actor,'session',p_session_id,'put','pending',request_body)
    on conflict(id) do nothing;
  get diagnostics rows_written = row_count;
  if rows_written = 0 then
    select * into previous from public.sync_operations where id = p_operation_id and owner_id = actor;
    if not found or previous.request is distinct from request_body or previous.result is null then
      raise exception using errcode = '22023', message = 'invalid_operation';
    end if;
    return previous.result;
  end if;

  if p_base_revision is null then
    insert into public.workout_sessions(id,owner_id,local_date,timezone,prescription,status,trainer_led,notes,ended_at,rest_end_at)
    values(p_session_id,actor,(p_document->>'local_date')::date,p_document->>'timezone',p_document->'prescription',p_document->>'status',coalesce((p_document->>'trainer_led')::boolean,false),coalesce(p_document->>'notes',''),(p_document->>'ended_at')::timestamptz,(p_document->>'rest_end_at')::timestamptz)
    on conflict(id) do nothing returning revision into current_revision;
  else
    update public.workout_sessions set
      local_date=(p_document->>'local_date')::date, timezone=p_document->>'timezone', prescription=p_document->'prescription',
      status=p_document->>'status', trainer_led=coalesce((p_document->>'trainer_led')::boolean,false), notes=coalesce(p_document->>'notes',''),
      ended_at=(p_document->>'ended_at')::timestamptz, rest_end_at=(p_document->>'rest_end_at')::timestamptz, revision=revision+1
    where id=p_session_id and owner_id=actor and revision=p_base_revision returning revision into current_revision;
  end if;
  if current_revision is null then
    result_body := jsonb_build_object('status','conflict','code','stale_revision');
    update public.sync_operations set status='conflict',result=result_body where id=p_operation_id and owner_id=actor;
  else
    -- An optional complete snapshot replaces child rows in this transaction.
    -- A failure anywhere rolls back the session, child rows, and receipt together.
    if (p_document->'prescription') ? 'entries' then
      if jsonb_typeof(p_document->'prescription'->'entries') <> 'array' or jsonb_array_length(p_document->'prescription'->'entries') > 50 then
        raise exception using errcode='22023',message='invalid_exercises';
      end if;
      delete from public.session_exercises where session_id=p_session_id and owner_id=actor;
      for exercise_row,exercise_position in
        select value,ordinality::integer-1 from jsonb_array_elements(p_document->'prescription'->'entries') with ordinality
      loop
        if jsonb_typeof(exercise_row) <> 'object' or jsonb_typeof(exercise_row->'exercise') <> 'object' or
           jsonb_typeof(exercise_row->'sets') <> 'array' or jsonb_array_length(exercise_row->'sets') > 20 or
           length(coalesce(exercise_row->>'name','')) not between 1 and 200 or
           length(coalesce(exercise_row->>'equipment','')) > 200 or
           length(coalesce(exercise_row->>'setting','')) > 200 or length(coalesce(exercise_row->>'notes','')) > 10000 then
          raise exception using errcode='22023',message='invalid_exercise';
        end if;
        insert into public.session_exercises(id,owner_id,session_id,position,exercise_name,equipment,machine_setting,prescription,notes,skipped,good_form)
        values(gen_random_uuid(),actor,p_session_id,exercise_position,exercise_row->>'name',coalesce(exercise_row->>'equipment',''),coalesce(exercise_row->>'setting',''),exercise_row->'exercise',coalesce(exercise_row->>'notes',''),coalesce((exercise_row->>'skipped')::boolean,false),(exercise_row->>'goodForm')::boolean)
        returning id into exercise_id;
        foreach set_kind in array array['warmup','working'] loop
          set_array := case when set_kind='warmup' then coalesce(exercise_row->'warmups','[]'::jsonb) else exercise_row->'sets' end;
          if jsonb_typeof(set_array) <> 'array' or jsonb_array_length(set_array) > 20 then raise exception using errcode='22023',message='invalid_sets'; end if;
          for set_row,set_position in select value,ordinality::integer-1 from jsonb_array_elements(set_array) with ordinality loop
            if jsonb_typeof(set_row) <> 'object' or jsonb_typeof(set_row->'done') <> 'boolean' then raise exception using errcode='22023',message='invalid_set'; end if;
            insert into public.workout_sets(id,owner_id,exercise_id,position,set_type,weight_lb,reps,seconds,rir,completed)
            values(gen_random_uuid(),actor,exercise_id,set_position,set_kind,nullif(set_row->>'weight','')::numeric,
              case when coalesce((exercise_row->'exercise'->>'timed')::boolean,false) then null else nullif(set_row->>'reps','')::integer end,
              case when coalesce((exercise_row->'exercise'->>'timed')::boolean,false) then nullif(set_row->>'reps','')::numeric else null end,
              nullif(set_row->>'rir','')::numeric,(set_row->>'done')::boolean);
          end loop;
        end loop;
      end loop;
    end if;
    result_body := jsonb_build_object('status','applied','revision',current_revision);
    update public.sync_operations set status='applied',result=result_body where id=p_operation_id and owner_id=actor;
  end if;
  return result_body;
end $$;
revoke all on function public.apply_workout_session(uuid,uuid,bigint,jsonb) from public, anon;
grant execute on function public.apply_workout_session(uuid,uuid,bigint,jsonb) to authenticated;

-- An authenticated account may check only whether it is the provisioned owner.
create function public.is_current_owner() returns boolean
language sql stable security invoker set search_path = ''
as $$ select private.is_owner() $$;
revoke all on function public.is_current_owner() from public, anon;
grant execute on function public.is_current_owner() to authenticated;
