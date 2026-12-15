import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {expect,it} from 'vitest';
it('allows only the owner to rotate and revoke device token hashes',async()=>{
 const db=new PGlite();const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon; insert into auth.users values ('${owner}'),('${other}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql','20261215000200_health_device_tokens.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}'); set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false);`);
  await db.query('select public.rotate_health_device_token($1)',['a'.repeat(64)]);
  await db.query('select public.rotate_health_device_token($1)',['b'.repeat(64)]);
  const active=await db.query<{value:{status:string;token_hash?:string}}>('select public.health_device_status() as value');expect(active.rows[0].value.status).toBe('active');expect(active.rows[0].value).not.toHaveProperty('token_hash');
  await expect(db.query('select * from private.health_device_tokens')).rejects.toThrow();
  await db.query('select public.revoke_health_device_token()');expect((await db.query<{value:{status:string}}>('select public.health_device_status() as value')).rows[0].value.status).toBe('revoked');
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${other}',false); set role authenticated;`);
  await expect(db.query('select public.rotate_health_device_token($1)',['c'.repeat(64)])).rejects.toThrow('not_authorized');
  await db.exec('reset role; set role anon');await expect(db.query('select public.health_device_status()')).rejects.toThrow();
 }finally{await db.close()}
},30000);
