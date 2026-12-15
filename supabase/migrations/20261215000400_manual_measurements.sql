-- Owner-only writes preserve identity, respect deletions and never trust a caller-supplied owner.
create table private.manual_measurement_requests (
 owner_id uuid not null references auth.users(id) on delete cascade,
 operation_id uuid not null,
 request jsonb not null,
 primary key(owner_id,operation_id)
);
alter table private.manual_measurement_requests enable row level security;
revoke all on private.manual_measurement_requests from public,anon,authenticated;
create function public.add_manual_measurement(p_id uuid,p_observed_at timestamptz,p_timezone text,p_metric text,p_value numeric,p_unit text,p_source text,p_source_id text,p_original_timestamp text,p_original_unit text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); fingerprint_value text; changed integer; request_body jsonb; previous_request jsonb;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized';end if;
 if p_id is null or p_observed_at is null or p_timezone is null or length(p_timezone)>128 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) or p_value is null or p_value<0 or p_value>1000000 or p_source is null or p_source not in ('manual','inbody','home_scale') or
 not ((p_metric in ('weight','inbody_skeletal_muscle','home_muscle_mass','bone_mass') and p_unit='lb') or (p_metric='waist' and p_unit='in') or (p_metric in ('body_fat','home_skeletal_muscle_percent','body_water') and p_unit='%') or (p_metric='bmi' and p_unit='index') or (p_metric='steps' and p_unit='count') or (p_metric='sleep' and p_unit='hr')) or
 (p_unit='%' and p_value>100) or (p_metric='sleep' and p_value>24) or (p_metric='steps' and trunc(p_value)<>p_value) or (p_metric='inbody_skeletal_muscle' and p_source<>'inbody') or (p_metric in ('home_skeletal_muscle_percent','home_muscle_mass') and p_source<>'home_scale') or length(coalesce(p_source_id,''))>256 or length(coalesce(p_original_timestamp,''))>100 or length(coalesce(p_original_unit,''))>20 then
  raise exception using errcode='22023',message='invalid_measurement';
 end if;
 fingerprint_value:='manual:'||p_id::text;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||'|match|'||p_metric||'|'||extract(epoch from p_observed_at)::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||'|'||fingerprint_value,0));
 request_body:=jsonb_build_object('instant',extract(epoch from p_observed_at),'timezone',p_timezone,'metric',p_metric,'value',p_value,'unit',p_unit,'source',p_source,'source_id',p_source_id,'original_timestamp',p_original_timestamp,'original_unit',p_original_unit);
 insert into private.manual_measurement_requests(owner_id,operation_id,request) values(actor,p_id,request_body) on conflict do nothing;
 get diagnostics changed=row_count;
 if changed=0 then
  select request into previous_request from private.manual_measurement_requests where owner_id=actor and operation_id=p_id;
  if previous_request is distinct from request_body then raise exception using errcode='22023',message='invalid_operation';end if;
  return jsonb_build_object('accepted',0,'duplicates',1);
 end if;
 if exists(select 1 from private.measurement_tombstones where owner_id=actor and fingerprint=fingerprint_value) then return jsonb_build_object('accepted',0,'duplicates',1);end if;
 insert into public.measurements(id,owner_id,observed_at,local_date,timezone,metric,value,unit,source,source_id,fingerprint,original_timestamp,original_unit)
 values(p_id,actor,p_observed_at,(p_observed_at at time zone p_timezone)::date,p_timezone,p_metric,p_value,p_unit,p_source,p_source_id,fingerprint_value,p_original_timestamp,p_original_unit)
 on conflict(owner_id,fingerprint) do nothing;
 get diagnostics changed=row_count;return jsonb_build_object('accepted',changed,'duplicates',1-changed);
end $$;
revoke all on function public.add_manual_measurement(uuid,timestamptz,text,text,numeric,text,text,text,text,text) from public,anon;
grant execute on function public.add_manual_measurement(uuid,timestamptz,text,text,numeric,text,text,text,text,text) to authenticated;

create function public.edit_measurement(p_id uuid,p_value numeric) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); item public.measurements%rowtype;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized';end if;
 select * into item from public.measurements where id=p_id and owner_id=actor for update;
 if not found then return false;end if;
 if p_value is null or p_value<0 or p_value>1000000 or (item.unit='%' and p_value>100) or (item.metric='sleep' and p_value>24) or (item.metric='steps' and trunc(p_value)<>p_value) then raise exception using errcode='22023',message='invalid_measurement';end if;
 update public.measurements set value=p_value,manual_override=true where id=p_id and owner_id=actor;return true;
end $$;
revoke all on function public.edit_measurement(uuid,numeric) from public,anon;
grant execute on function public.edit_measurement(uuid,numeric) to authenticated;

create function public.delete_measurement(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); fingerprint_value text; item_metric text; item_time timestamptz;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized';end if;
 select fingerprint,metric,observed_at into fingerprint_value,item_metric,item_time from public.measurements where id=p_id and owner_id=actor;
 if not found then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||'|match|'||item_metric||'|'||extract(epoch from item_time)::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||'|'||fingerprint_value,0));
 select fingerprint into fingerprint_value from public.measurements where id=p_id and owner_id=actor for update;
 if not found then return false;end if;
 insert into private.measurement_tombstones(owner_id,fingerprint) select actor,fingerprint from private.measurement_aliases where owner_id=actor and measurement_id=p_id on conflict do nothing;
 insert into private.measurement_tombstones(owner_id,fingerprint) values(actor,fingerprint_value) on conflict do nothing;
 delete from public.measurements where id=p_id and owner_id=actor;return true;
end $$;
revoke all on function public.delete_measurement(uuid) from public,anon;
grant execute on function public.delete_measurement(uuid) to authenticated;
