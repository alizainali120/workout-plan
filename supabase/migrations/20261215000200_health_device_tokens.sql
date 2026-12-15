-- Hashes only. Plain device tokens are generated and shown once by the server.
create table private.health_device_tokens (
 id uuid primary key default gen_random_uuid(),
 ordinal bigint generated always as identity unique,
 owner_id uuid not null references auth.users(id) on delete cascade,
 timezone text not null default 'America/Chicago' check(length(timezone)<=128),
 token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now(),
 revoked_at timestamptz,
 last_success_at timestamptz,
 last_accepted integer not null default 0 check (last_accepted >= 0),
 last_skipped integer not null default 0 check (last_skipped >= 0),
 last_failed integer not null default 0 check (last_failed >= 0)
);
alter table private.health_device_tokens enable row level security;
revoke all on private.health_device_tokens from public,anon,authenticated;
create unique index one_active_health_device_token on private.health_device_tokens(owner_id) where revoked_at is null;

create function public.rotate_health_device_token(p_hash text,p_timezone text default 'America/Chicago') returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); new_id uuid;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized'; end if;
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_timezone is null or length(p_timezone)>128 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception using errcode='22023',message='invalid_hash'; end if;
 -- Serializes concurrent rotations and revocations for this owner.
 perform 1 from private.owner_access where user_id=actor for update;
 update private.health_device_tokens set revoked_at=now() where owner_id=actor and revoked_at is null;
 insert into private.health_device_tokens(owner_id,token_hash,timezone) values(actor,p_hash,p_timezone) returning id into new_id;
 return new_id;
end $$;
revoke all on function public.rotate_health_device_token(text,text) from public,anon;
grant execute on function public.rotate_health_device_token(text,text) to authenticated;

create function public.revoke_health_device_token() returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); changed integer;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized'; end if;
 perform 1 from private.owner_access where user_id=actor for update;
 update private.health_device_tokens set revoked_at=now() where owner_id=actor and revoked_at is null;
 get diagnostics changed = row_count;
 return changed > 0;
end $$;
revoke all on function public.revoke_health_device_token() from public,anon;
grant execute on function public.revoke_health_device_token() to authenticated;

create function public.health_device_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); device private.health_device_tokens%rowtype;
begin
 if actor is null or not (select private.is_owner()) then raise exception using errcode='42501',message='not_authorized'; end if;
 select * into device from private.health_device_tokens where owner_id=actor order by ordinal desc limit 1;
 if not found then return jsonb_build_object('status','not_configured'); end if;
 return jsonb_build_object('id',device.id,'status',case when device.revoked_at is null then 'active' else 'revoked' end,'created_at',device.created_at,'timezone',device.timezone,'last_success_at',device.last_success_at,'accepted',device.last_accepted,'skipped',device.last_skipped,'failed',device.last_failed);
end $$;
revoke all on function public.health_device_status() from public,anon;
grant execute on function public.health_device_status() to authenticated;
