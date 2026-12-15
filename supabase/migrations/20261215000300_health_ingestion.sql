-- All health ingestion functions are executable by the server role only.
alter table public.measurements add column original_timestamp text;
alter table public.measurements add column original_unit text;
alter table public.measurements add column manual_override boolean not null default false;
alter table public.measurements add column origin text not null default 'manual' check(origin in ('manual','vesync_csv','apple_health')); 
alter table public.measurements add constraint measurements_id_owner_unique unique(id,owner_id);
create index measurements_owner_metric_time on public.measurements(owner_id,metric,observed_at);
create table private.measurement_aliases (
 owner_id uuid not null references auth.users(id) on delete cascade,
 fingerprint text not null,
 measurement_id uuid not null,
 source text not null,
 original_value numeric,
 primary key(owner_id,fingerprint),
 foreign key(measurement_id,owner_id) references public.measurements(id,owner_id) on delete cascade
);
alter table private.measurement_aliases enable row level security;
revoke all on private.measurement_aliases from public,anon,authenticated;
revoke insert,update,delete on public.measurements from authenticated;
create table private.measurement_tombstones (
 owner_id uuid not null references auth.users(id) on delete cascade,
 fingerprint text not null,
 deleted_at timestamptz not null default now(),
 primary key(owner_id,fingerprint)
);
alter table private.measurement_tombstones enable row level security;
revoke all on private.measurement_tombstones from public,anon,authenticated;
create table private.health_ip_limits (
 ip_hash text primary key check(ip_hash ~ '^[0-9a-f]{64}$'),
 window_started timestamptz not null,
 requests integer not null check(requests > 0)
);
alter table private.health_ip_limits enable row level security;
revoke all on private.health_ip_limits from public,anon,authenticated;
create index health_ip_limits_window on private.health_ip_limits(window_started);

create table public.measurement_review_flags (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 metric text not null,
 local_date date not null,
 existing_source text not null,
 incoming_source text not null,
 status text not null default 'open' check(status in ('open','dismissed')),
 created_at timestamptz not null default now(),
 unique(owner_id,metric,local_date,existing_source,incoming_source)
);
alter table public.measurement_review_flags enable row level security;
revoke all on public.measurement_review_flags from public,anon,authenticated;
grant select,update,delete on public.measurement_review_flags to authenticated;
create policy owner_only on public.measurement_review_flags for all to authenticated
 using ((select private.is_owner()) and owner_id=(select auth.uid()))
 with check ((select private.is_owner()) and owner_id=(select auth.uid()));
create index measurement_review_owner_status on public.measurement_review_flags(owner_id,status);

create function public.authorize_health_request(p_token_hash text,p_ip_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare count_now integer; device_timezone text;
begin
 if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status','invalid_request'); end if;
 delete from private.health_ip_limits where ip_hash in (select ip_hash from private.health_ip_limits where window_started < now()-interval '1 day' order by window_started limit 32);
 insert into private.health_ip_limits(ip_hash,window_started,requests) values(p_ip_hash,now(),1)
 on conflict(ip_hash) do update set
  window_started=case when private.health_ip_limits.window_started <= now()-interval '1 minute' then now() else private.health_ip_limits.window_started end,
  requests=case when private.health_ip_limits.window_started <= now()-interval '1 minute' then 1 else private.health_ip_limits.requests+1 end
 returning requests into count_now;
 if count_now>60 then return jsonb_build_object('status','rate_limited'); end if;
 select timezone into device_timezone from private.health_device_tokens where token_hash=p_token_hash and revoked_at is null;
 if not found then return jsonb_build_object('status','not_authenticated'); end if;
 return jsonb_build_object('status','ok','timezone',device_timezone);
end $$;
revoke all on function public.authorize_health_request(text,text) from public,anon,authenticated;
grant execute on function public.authorize_health_request(text,text) to service_role;

create function public.ingest_health_readings(p_token_hash text,p_timezone text,p_readings jsonb,p_skipped integer,p_failed integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare device private.health_device_tokens%rowtype; item jsonb; match_count integer; match_id uuid; alias_row private.measurement_aliases%rowtype; metric_name text; unit_name text; source_name text; fingerprint_value text; source_id_value text; kind_name text; observed timestamptz; day_value date; numeric_value numeric; previous public.measurements%rowtype; accepted integer:=0; skipped integer:=p_skipped; failed integer:=p_failed; changed integer;
begin
 if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_timezone is null or length(p_timezone)>128 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) or p_readings is null or jsonb_typeof(p_readings)<>'array' or jsonb_array_length(p_readings)>1000 or octet_length(p_readings::text)>524288 or p_skipped is null or p_skipped<0 or p_failed is null or p_failed<0 then
  raise exception using errcode='22023',message='invalid_request';
 end if;
 select * into device from private.health_device_tokens where token_hash=p_token_hash and revoked_at is null for update;
 if not found then return jsonb_build_object('error','not_authenticated'); end if;
 if device.timezone<>p_timezone then return jsonb_build_object('error','timezone_changed'); end if;
 for item in select value from jsonb_array_elements(p_readings) loop
  begin
   if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'metric') is distinct from 'string' or jsonb_typeof(item->'value') is distinct from 'number' or jsonb_typeof(item->'unit') is distinct from 'string' or jsonb_typeof(item->'kind') is distinct from 'string' or jsonb_typeof(item->'observedAt') is distinct from 'string' or jsonb_typeof(item->'localDate') is distinct from 'string' or jsonb_typeof(item->'originalTimestamp') is distinct from 'string' or jsonb_typeof(item->'identity') is distinct from 'string' then failed:=failed+1;continue; end if;
   metric_name:=item->>'metric';unit_name:=item->>'unit';kind_name:=item->>'kind';source_name:=coalesce(nullif(item->>'source',''),'Unknown');source_id_value:=nullif(item->>'sourceId','');numeric_value:=(item->>'value')::numeric;observed:=(item->>'observedAt')::timestamptz;day_value:=(item->>'localDate')::date;fingerprint_value:='health:'||(item->>'identity');
   if not ((metric_name='weight' and unit_name='lb' and kind_name='sample') or (metric_name='body_fat' and unit_name='%' and kind_name='sample') or (metric_name='steps' and unit_name='count' and kind_name='daily') or (metric_name='sleep' and unit_name='hr' and kind_name='daily')) or numeric_value<0 or numeric_value>1000000 or (metric_name='body_fat' and numeric_value>100) or (metric_name='sleep' and numeric_value>24) or (metric_name='steps' and trunc(numeric_value)<>numeric_value) or octet_length(source_name)>256 or octet_length(source_id_value)>500 or octet_length(fingerprint_value)>1024 or length(item->>'originalTimestamp')>100 or day_value<>(observed at time zone p_timezone)::date then failed:=failed+1;continue;end if;
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(device.owner_id::text||'|match|'||metric_name||'|'||extract(epoch from observed)::text,0));
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(device.owner_id::text||'|'||fingerprint_value,0));
   if exists(select 1 from private.measurement_tombstones where owner_id=device.owner_id and fingerprint=fingerprint_value) then skipped:=skipped+1;continue;end if;
   if kind_name='sample' then
    select * into alias_row from private.measurement_aliases where owner_id=device.owner_id and fingerprint=fingerprint_value;
    if found then
      if alias_row.original_value is not null and abs(alias_row.original_value-numeric_value)>0.00015 then
       insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(device.owner_id,metric_name,day_value,'vesync_csv',source_name) on conflict do nothing;failed:=failed+1;
      else skipped:=skipped+1;end if;continue;
    end if;
    if metric_name in ('weight','body_fat') and source_name ~* '(^|[^[:alpha:]])vesync([^[:alpha:]]|$)' then
      select count(*),min(id::text)::uuid into match_count,match_id from public.measurements where owner_id=device.owner_id and metric=metric_name and unit=unit_name and observed_at=observed and source='vesync_csv' and abs(value-numeric_value)<=0.00015;
      if match_count=1 then
       insert into private.measurement_aliases(owner_id,fingerprint,measurement_id,source,original_value) values(device.owner_id,fingerprint_value,match_id,source_name,numeric_value) on conflict do nothing;skipped:=skipped+1;continue;
      elsif match_count>1 then
       insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(device.owner_id,metric_name,day_value,'vesync_csv',source_name) on conflict do nothing;
      end if;
    end if;
    if source_id_value is not null then
     select * into previous from public.measurements where owner_id=device.owner_id and fingerprint=fingerprint_value for update;
     if found and (previous.source<>source_name or previous.manual_override) then
      insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(device.owner_id,metric_name,day_value,previous.source,source_name) on conflict do nothing;
      failed:=failed+1;continue;
     end if;
    end if;
    -- Keep distinct same-time samples but flag an ambiguous overlap for review.
    for previous in select * from public.measurements where owner_id=device.owner_id and metric=metric_name and unit=unit_name and (observed_at=observed or (abs(extract(epoch from (observed_at-observed)))<=120 and abs(value-numeric_value)<=0.1)) and fingerprint<>fingerprint_value loop
      insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(device.owner_id,metric_name,day_value,previous.source,source_name) on conflict do nothing;
    end loop;
    if source_id_value is null then
     insert into public.measurements(id,owner_id,observed_at,local_date,timezone,metric,value,unit,source,source_id,origin,fingerprint,original_timestamp,original_unit)
      values(gen_random_uuid(),device.owner_id,observed,day_value,p_timezone,metric_name,numeric_value,unit_name,source_name,null,'apple_health',fingerprint_value,item->>'originalTimestamp',item->>'originalUnit') on conflict(owner_id,fingerprint) do nothing;
    else
     insert into public.measurements(id,owner_id,observed_at,local_date,timezone,metric,value,unit,source,source_id,origin,fingerprint,original_timestamp,original_unit)
      values(gen_random_uuid(),device.owner_id,observed,day_value,p_timezone,metric_name,numeric_value,unit_name,source_name,source_id_value,'apple_health',fingerprint_value,item->>'originalTimestamp',item->>'originalUnit')
      on conflict(owner_id,fingerprint) do update set observed_at=excluded.observed_at,local_date=excluded.local_date,timezone=excluded.timezone,value=excluded.value,unit=excluded.unit,original_timestamp=excluded.original_timestamp,original_unit=excluded.original_unit
      where public.measurements.source=excluded.source and not public.measurements.manual_override and (public.measurements.value is distinct from excluded.value or public.measurements.observed_at is distinct from excluded.observed_at or public.measurements.unit is distinct from excluded.unit);
    end if;
    get diagnostics changed=row_count;if changed=1 then accepted:=accepted+1;else skipped:=skipped+1;end if;
   else
    select * into previous from public.measurements where owner_id=device.owner_id and fingerprint=fingerprint_value for update;
    if found and (previous.source<>source_name or previous.manual_override) then
     insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(device.owner_id,metric_name,day_value,previous.source,source_name) on conflict do nothing;
     failed:=failed+1;continue;
    end if;
    if found and previous.value=numeric_value and previous.unit=unit_name then skipped:=skipped+1;continue;end if;
    insert into public.measurements(id,owner_id,observed_at,local_date,timezone,metric,value,unit,source,origin,fingerprint,original_timestamp,original_unit)
     values(gen_random_uuid(),device.owner_id,observed,day_value,p_timezone,metric_name,numeric_value,unit_name,source_name,'apple_health',fingerprint_value,item->>'originalTimestamp',item->>'originalUnit')
     on conflict(owner_id,fingerprint) do update set observed_at=excluded.observed_at,value=excluded.value,unit=excluded.unit,timezone=excluded.timezone,original_timestamp=excluded.original_timestamp,original_unit=excluded.original_unit where public.measurements.source=excluded.source and not public.measurements.manual_override;
    get diagnostics changed=row_count;
    if changed=1 then accepted:=accepted+1;else
     select * into previous from public.measurements where owner_id=device.owner_id and fingerprint=fingerprint_value;
     if found and (previous.source<>source_name or previous.manual_override) then insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(device.owner_id,metric_name,day_value,previous.source,source_name) on conflict do nothing;failed:=failed+1;else skipped:=skipped+1;end if;
    end if;
   end if;
  exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format or check_violation or numeric_value_out_of_range then failed:=failed+1;
  end;
 end loop;
 update private.health_device_tokens set last_success_at=case when failed=0 then now() else last_success_at end,last_accepted=accepted,last_skipped=skipped,last_failed=failed where id=device.id;
 return jsonb_build_object('accepted',accepted,'skipped',skipped,'failed',failed);
end $$;
revoke all on function public.ingest_health_readings(text,text,jsonb,integer,integer) from public,anon,authenticated;
grant execute on function public.ingest_health_readings(text,text,jsonb,integer,integer) to service_role;

-- The status response includes only the latest health reading and safe counts;
-- token hashes are never returned.
create or replace function public.health_device_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); device private.health_device_tokens%rowtype; latest jsonb;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized'; end if;
 select * into device from private.health_device_tokens where owner_id=actor order by ordinal desc limit 1;
 if not found then return jsonb_build_object('status','not_configured'); end if;
 select jsonb_build_object('metric',metric,'value',value,'unit',unit,'observed_at',observed_at,'source',source) into latest from public.measurements where owner_id=actor and origin='apple_health' order by observed_at desc,id desc limit 1;
 return jsonb_build_object('id',device.id,'status',case when device.revoked_at is null then 'active' else 'revoked' end,'created_at',device.created_at,'timezone',device.timezone,'last_success_at',device.last_success_at,'accepted',device.last_accepted,'skipped',device.last_skipped,'failed',device.last_failed,'latest',latest);
end $$;
