import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {expect,it} from 'vitest';
const owner='00000000-0000-4000-8000-000000000031',other='00000000-0000-4000-8000-000000000032',id='10000000-0000-4000-8000-000000000031';
it('isolates, edits and tombstones manual measurements without allowing replay to restore them',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;insert into auth.users values ('${owner}'),('${other}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql','20261215000200_health_device_tokens.sql','20261215000300_health_ingestion.sql','20261215000400_manual_measurements.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}');set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);
  const add=async()=>(await db.query<{value:{accepted:number;duplicates:number}}>('select public.add_manual_measurement($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as value',[id,'2026-03-08T05:30:00Z','America/Chicago','weight',100,'lb','manual',null,'2026-03-07T23:30:00-06:00','lb'])).rows[0].value;
  expect(await add()).toEqual({accepted:1,duplicates:0});expect(await add()).toEqual({accepted:0,duplicates:1});await expect(db.query('select public.add_manual_measurement($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,'2026-03-08T05:30:00Z','America/Chicago','weight',101,'lb','manual',null,'2026-03-07T23:30:00-06:00','lb'])).rejects.toThrow('invalid_operation');
  const local=await db.query<{local_date:Date}>('select local_date from public.measurements');expect(String(local.rows[0].local_date)).toContain('2026');
  await db.query('select public.edit_measurement($1,$2)',[id,101]);expect((await db.query<{manual_override:boolean}>('select manual_override from public.measurements')).rows[0].manual_override).toBe(true);
  await expect(db.exec('delete from public.measurements')).rejects.toThrow();await db.query('select public.delete_measurement($1)',[id]);expect(await add()).toEqual({accepted:0,duplicates:1});expect((await db.query('select * from public.measurements')).rows).toHaveLength(0);
  await db.exec(`reset role;select set_config('request.jwt.claim.sub','${other}',false);set role authenticated;`);await expect(add()).rejects.toThrow('not_authorized');
 }finally{await db.close()}
},30000);
