import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

it('isolates the provisioned owner, denies anonymous and enforces child ownership', async () => {
 const db = new PGlite();
 const owner='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002';
 const session='10000000-0000-4000-8000-000000000001', exercise='20000000-0000-4000-8000-000000000001';
 try {
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$; grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon; insert into auth.users values ('${owner}'), ('${other}');`);
  await db.exec(await readFile('supabase/migrations/20261215000000_private_data.sql','utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}');`);
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false);`);
  await db.exec(`insert into public.workout_sessions(id,owner_id,local_date,timezone,prescription,status) values ('${session}','${owner}','2026-12-15','America/Chicago','{}','in_progress'); insert into public.session_exercises(id,owner_id,session_id,position,exercise_name,prescription) values ('${exercise}','${owner}','${session}',0,'Synthetic lift','{}');`);
  expect((await db.query('select * from public.workout_sessions')).rows).toHaveLength(1);
  await expect(db.exec(`insert into public.measurements(id,owner_id,observed_at,local_date,timezone,metric,value,unit,source,fingerprint) values (gen_random_uuid(),'${other}',now(),current_date,'UTC','Weight',100,'lb','test','x')`)).rejects.toThrow();
  await db.exec(`reset role; insert into public.workout_sessions(id,owner_id,local_date,timezone,prescription,status) values ('10000000-0000-4000-8000-000000000002','${other}','2026-12-15','UTC','{}','in_progress'); select set_config('request.jwt.claim.sub','${owner}',false); set role authenticated;`);
  await expect(db.exec(`insert into public.session_exercises(id,owner_id,session_id,position,exercise_name,prescription) values (gen_random_uuid(),'${owner}','10000000-0000-4000-8000-000000000002',0,'Synthetic','{}')`)).rejects.toThrow(/foreign key/i);
  await expect(db.exec(`update public.workout_sessions set owner_id='${other}' where id='${session}'`)).rejects.toThrow();
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${other}',false); set role authenticated;`);
  for (const table of ['program_templates','workout_sessions','session_exercises','workout_sets','cardio_logs','measurements','sync_operations']) expect((await db.query(`select * from public.${table}`)).rows).toHaveLength(0);
  expect((await db.query(`update public.workout_sessions set notes='forbidden' where id='${session}' returning *`)).rows).toHaveLength(0);
  expect((await db.query(`delete from public.workout_sessions where id='${session}' returning *`)).rows).toHaveLength(0);
  expect((await db.query('select * from public.session_exercises')).rows).toHaveLength(0);
  await expect(db.exec(`insert into public.workout_sets(id,owner_id,exercise_id,position,set_type) values (gen_random_uuid(),'${other}','${exercise}',0,'working')`)).rejects.toThrow();
  await expect(db.exec(`insert into public.workout_sets(id,owner_id,exercise_id,position,set_type) values (gen_random_uuid(),'${owner}','${exercise}',0,'working')`)).rejects.toThrow();
  await db.exec('reset role; set role anon');
  for (const table of ['program_templates','workout_sessions','session_exercises','workout_sets','cardio_logs','measurements','sync_operations']) await expect(db.query(`select * from public.${table}`)).rejects.toThrow();
 } finally { await db.close(); }
}, 30000);
