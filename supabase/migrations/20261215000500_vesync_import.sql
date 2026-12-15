-- A preview performs no writes. Matching requires one exact timestamp, metric,
-- unit and value match with an Apple Health source identifying VeSync.
create function public.import_vesync_measurements(p_timezone text,p_rows jsonb,p_preview boolean default true) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid());item jsonb;metric_name text;unit_name text;fingerprint_value text;source_label text;observed timestamptz;day_value date;numeric_value numeric;row_id uuid;matches integer;nearby integer;match_id uuid;new_count integer:=0;duplicates integer:=0;matched integer:=0;uncertain integer:=0;invalid integer:=0;seen text[]:=array[]::text[];
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized';end if;
 if p_timezone is null or length(p_timezone)>128 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) or p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>500 or octet_length(p_rows::text)>524288 or p_preview is null then raise exception using errcode='22023',message='invalid_request';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  begin
   if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'id') is distinct from 'string' or jsonb_typeof(item->'observedAt') is distinct from 'string' or jsonb_typeof(item->'metric') is distinct from 'string' or jsonb_typeof(item->'value') is distinct from 'number' or jsonb_typeof(item->'unit') is distinct from 'string' or jsonb_typeof(item->'fingerprint') is distinct from 'string' or jsonb_typeof(item->'originalTimestamp') is distinct from 'string' or jsonb_typeof(item->'originalUnit') is distinct from 'string' then invalid:=invalid+1;continue;end if;
   row_id:=(item->>'id')::uuid;observed:=(item->>'observedAt')::timestamptz;day_value:=(observed at time zone p_timezone)::date;metric_name:=item->>'metric';unit_name:=item->>'unit';numeric_value:=(item->>'value')::numeric;fingerprint_value:='csv:'||(item->>'fingerprint');
   if (item->>'fingerprint') !~ '^[0-9a-f]{64}$' or numeric_value<0 or numeric_value>1000000 or not ((metric_name in ('weight','home_muscle_mass','bone_mass') and unit_name='lb') or (metric_name in ('body_fat','home_skeletal_muscle_percent','body_water') and unit_name='%') or (metric_name='bmi' and unit_name='index')) or (unit_name='%' and numeric_value>100) or octet_length(item->>'originalTimestamp')>100 or octet_length(item->>'originalUnit')>20 then invalid:=invalid+1;continue;end if;
   if fingerprint_value=any(seen) then duplicates:=duplicates+1;continue;end if;seen:=array_append(seen,fingerprint_value);
   if not p_preview then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||'|match|'||metric_name||'|'||extract(epoch from observed)::text,0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||'|'||fingerprint_value,0));
   end if;
   if exists(select 1 from private.measurement_tombstones where owner_id=actor and fingerprint=fingerprint_value) or exists(select 1 from private.measurement_aliases where owner_id=actor and fingerprint=fingerprint_value) or exists(select 1 from public.measurements where owner_id=actor and fingerprint=fingerprint_value) then duplicates:=duplicates+1;continue;end if;
   matches:=0;match_id:=null;
   if metric_name in ('weight','body_fat') then
    select count(*),min(id::text)::uuid into matches,match_id from public.measurements where owner_id=actor and metric=metric_name and unit=unit_name and observed_at=observed and fingerprint like 'health:%' and source ~* '(^|[^[:alpha:]])vesync([^[:alpha:]]|$)' and abs(value-numeric_value)<=0.00015;
   end if;
   if matches=1 then
    if not p_preview then insert into private.measurement_aliases(owner_id,fingerprint,measurement_id,source,original_value) values(actor,fingerprint_value,match_id,'vesync_csv',numeric_value) on conflict do nothing;end if;
    matched:=matched+1;continue;
   end if;
   nearby:=matches;
   if metric_name in ('weight','body_fat') and nearby=0 then
    select count(*) into nearby from public.measurements where owner_id=actor and metric=metric_name and unit=unit_name and fingerprint like 'health:%' and (observed_at=observed or (abs(extract(epoch from (observed_at-observed)))<=120 and abs(value-numeric_value)<=0.1));
   end if;
   if nearby>0 then
    uncertain:=uncertain+1;
    if not p_preview then select source into source_label from public.measurements where owner_id=actor and metric=metric_name and unit=unit_name and fingerprint like 'health:%' and (observed_at=observed or (abs(extract(epoch from (observed_at-observed)))<=120 and abs(value-numeric_value)<=0.1)) limit 1;
      insert into public.measurement_review_flags(owner_id,metric,local_date,existing_source,incoming_source) values(actor,metric_name,day_value,coalesce(source_label,'Apple Health VeSync'),'vesync_csv') on conflict do nothing;end if;
   end if;
   if not p_preview then insert into public.measurements(id,owner_id,observed_at,local_date,timezone,metric,value,unit,source,origin,fingerprint,original_timestamp,original_unit) values(row_id,actor,observed,day_value,p_timezone,metric_name,numeric_value,unit_name,'vesync_csv','vesync_csv',fingerprint_value,item->>'originalTimestamp',item->>'originalUnit');end if;
   new_count:=new_count+1;
  exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format or check_violation or numeric_value_out_of_range or unique_violation then invalid:=invalid+1;
  end;
 end loop;
 return jsonb_build_object('new',new_count,'duplicates',duplicates,'matched',matched,'uncertain',uncertain,'invalid',invalid);
end $$;
revoke all on function public.import_vesync_measurements(text,jsonb,boolean) from public,anon;
grant execute on function public.import_vesync_measurements(text,jsonb,boolean) to authenticated;
