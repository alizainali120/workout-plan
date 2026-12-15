import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {expect,it} from 'vitest';
import {parseHealthExport} from '../lib/health/parse';
const owner='00000000-0000-4000-8000-000000000041',other='00000000-0000-4000-8000-000000000042',hash='a'.repeat(64);
it('reconciles exact VeSync samples in either import order, retains separate weigh-ins and tombstones aliases',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;insert into auth.users values ('${owner}'),('${other}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql','20261215000200_health_device_tokens.sql','20261215000300_health_ingestion.sql','20261215000400_manual_measurements.sql','20261215000500_vesync_import.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}');set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);await db.query('select public.rotate_health_device_token($1)',[hash]);
  const csv=(id:string,time:string,value:number,fingerprint:string)=>({id,observedAt:time,metric:'weight',value,unit:'lb',fingerprint,originalTimestamp:time,originalUnit:'lb'});
  const first=csv('10000000-0000-4000-8000-000000000041','2026-12-12T18:43:00Z',100,'b'.repeat(64));const second=csv('10000000-0000-4000-8000-000000000042','2026-12-12T19:43:00Z',101,'c'.repeat(64));
  const runCsv=async(rows:unknown[],preview:boolean)=>(await db.query<{value:{new:number;duplicates:number;matched:number;uncertain:number;invalid:number}}>('select public.import_vesync_measurements($1,$2::jsonb,$3) as value',['America/Chicago',JSON.stringify(rows),preview])).rows[0].value;
  const upload=async(date:string,qty:number)=>{await db.exec('reset role;set role service_role');const readings=parseHealthExport({data:{metrics:[{name:'body_mass',units:'lb',data:[{date,qty,source:'VeSync'}]}]}},{mode:'samples',timezone:'America/Chicago'}).readings;const result=await db.query<{value:{accepted:number;skipped:number;failed:number}}>('select public.ingest_health_readings($1,$2,$3::jsonb,0,0) as value',[hash,'America/Chicago',JSON.stringify(readings)]);await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);return result.rows[0].value};
  expect(await upload('2026-12-12 12:43:00 -0600',100)).toEqual({accepted:1,skipped:0,failed:0});
  expect(await runCsv([first],true)).toMatchObject({matched:1,new:0});expect(await runCsv([first],false)).toMatchObject({matched:1,new:0});expect(await runCsv([first],false)).toMatchObject({duplicates:1});
  expect(await runCsv([second],false)).toMatchObject({new:1});expect(await upload('2026-12-12 13:43:00 -0600',101)).toEqual({accepted:0,skipped:1,failed:0});expect((await db.query('select * from public.measurements')).rows).toHaveLength(2);
  const original=(await db.query<{id:string}>("select id from public.measurements where value=100")).rows[0].id;await db.query('select public.delete_measurement($1)',[original]);expect(await runCsv([first],false)).toMatchObject({duplicates:1});expect(await upload('2026-12-12 12:43:00 -0600',100)).toEqual({accepted:0,skipped:1,failed:0});expect((await db.query('select * from public.measurements')).rows).toHaveLength(1);
  await db.exec(`reset role;select set_config('request.jwt.claim.sub','${other}',false);set role authenticated;`);await expect(runCsv([first],false)).rejects.toThrow('not_authorized');
 }finally{await db.close()}
},30000);
