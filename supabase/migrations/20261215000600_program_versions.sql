-- Templates are append-only; a new version never changes an existing session snapshot.
revoke insert,update,delete on public.program_templates from authenticated;
create function private.valid_program_shape(p_definition jsonb) returns boolean
language sql stable set search_path='' as $$
 select case when jsonb_typeof(p_definition)='object' and jsonb_typeof(p_definition->'liftingDays')='object' and jsonb_typeof(p_definition->'recoveryDays')='object' and octet_length(p_definition::text)<=65536 then
  (select array_agg(k order by k)=array['Monday','Saturday','Thursday','Tuesday']::text[] from jsonb_object_keys(p_definition->'liftingDays') as k)
  and (select array_agg(k order by k)=array['Friday','Sunday','Wednesday']::text[] from jsonb_object_keys(p_definition->'recoveryDays') as k)
 else false end
$$;
revoke all on function private.valid_program_shape(jsonb) from public,anon,authenticated;
create function public.seed_default_program(p_definition jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid());
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized';end if;
 if not private.valid_program_shape(p_definition) then raise exception using errcode='22023',message='invalid_program';end if;
 perform 1 from private.owner_access where user_id=actor for update;
 insert into public.program_templates(owner_id,version,definition) values(actor,1,jsonb_set(p_definition,'{version}','1'::jsonb,true)) on conflict(owner_id,version) do nothing;
 return jsonb_build_object('status','ready');
end $$;
revoke all on function public.seed_default_program(jsonb) from public,anon;
grant execute on function public.seed_default_program(jsonb) to authenticated;
create function public.save_program_version(p_base_version integer,p_definition jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=(select auth.uid()); current_version integer; next_version integer;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized';end if;
 if p_base_version is null or p_base_version<1 or not private.valid_program_shape(p_definition) then raise exception using errcode='22023',message='invalid_program';end if;
 perform 1 from private.owner_access where user_id=actor for update;
 select max(version) into current_version from public.program_templates where owner_id=actor;
 if current_version is distinct from p_base_version then return jsonb_build_object('status','conflict');end if;
 next_version:=current_version+1;
 insert into public.program_templates(owner_id,version,definition) values(actor,next_version,jsonb_set(p_definition,'{version}',to_jsonb(next_version),true));
 return jsonb_build_object('status','saved','version',next_version);
end $$;
revoke all on function public.save_program_version(integer,jsonb) from public,anon;
grant execute on function public.save_program_version(integer,jsonb) to authenticated;
