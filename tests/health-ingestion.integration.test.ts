import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {expect,it} from 'vitest';
import {parseHealthExport} from '../lib/health/parse';
const owner='00000000-0000-4000-8000-000000000001',hash='a'.repeat(64),ip='b'.repeat(64);
it('authorizes only active device tokens, rate limits, deduplicates samples and protects daily totals',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;insert into auth.users values ('${owner}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql','20261215000200_health_device_tokens.sql','20261215000300_health_ingestion.sql','20261215000400_manual_measurements.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}');set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);
  await db.query('select public.rotate_health_device_token($1)',[hash]);await db.exec('reset role;set role service_role');
  const authorize=async(token:string,ipHash=ip)=>(await db.query<{value:{status:string;timezone?:string}}>('select public.authorize_health_request($1,$2) as value',[token,ipHash])).rows[0].value.status;
  expect(await authorize(hash)).toBe('ok');expect(await authorize('c'.repeat(64))).toBe('not_authenticated');
  const parse=(source:string,qty:number)=>parseHealthExport({data:{metrics:[{name:'step_count',units:'count',data:[{date:'2026-11-01 00:00:00 -0500',qty,source}]}]}},{mode:'daily',timezone:'America/Chicago'}).readings;
  const ingest=async(readings:unknown[])=>(await db.query<{result:{accepted:number;skipped:number;failed:number}}>('select public.ingest_health_readings($1,$2,$3::jsonb,0,0) as result',[hash,'America/Chicago',JSON.stringify(readings)])).rows[0].result;
  expect(await ingest(parse('Watch A',5000))).toEqual({accepted:1,skipped:0,failed:0});expect(await ingest(parse('Watch A',5000))).toEqual({accepted:0,skipped:1,failed:0});expect(await ingest(parse('Watch A',5100))).toEqual({accepted:1,skipped:0,failed:0});expect(await ingest(parse('Watch B',6000))).toEqual({accepted:0,skipped:0,failed:1});
  await db.exec('reset role;set role authenticated');const rows=await db.query<{value:{status:string;timezone?:string}}>('select value from public.measurements');expect(Number(rows.rows[0].value)).toBe(5100);expect((await db.query('select * from public.measurement_review_flags')).rows).toHaveLength(1);
  await db.exec('reset role;set role service_role');
  const sample=(source:string,qty:number,sampleId?:string)=>parseHealthExport({data:{metrics:[{name:'body_mass',units:'lb',data:[{date:'2026-11-01 01:30:00 -0500',qty,source,id:sampleId}]}]}},{mode:'samples',timezone:'America/Chicago'}).readings;
  expect(await ingest(sample('Scale',200,'sample-1'))).toEqual({accepted:1,skipped:0,failed:0});expect(await ingest(sample('Scale',201,'sample-1'))).toEqual({accepted:1,skipped:0,failed:0});expect(await ingest(sample('Scale',201,'sample-1'))).toEqual({accepted:0,skipped:1,failed:0});
  expect(await ingest(sample('Other scale',202))).toEqual({accepted:1,skipped:0,failed:0});
  await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);const weights=await db.query<{value:string}>("select value from public.measurements where metric='weight' order by value");expect(weights.rows.map(r=>Number(r.value))).toEqual([201,202]);expect((await db.query('select * from public.measurement_review_flags')).rows).toHaveLength(2);
  const record=(await db.query<{id:string}>("select id from public.measurements where metric='weight' and source='Scale'")).rows[0];await db.query('select public.edit_measurement($1,$2)',[record.id,205]);
  await db.exec('reset role;set role service_role');expect(await ingest(sample('Scale',203,'sample-1'))).toEqual({accepted:0,skipped:0,failed:1});
  await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);const edited=await db.query<{value:string}>('select value from public.measurements where id=$1',[record.id]);expect(Number(edited.rows[0].value)).toBe(205);await db.query('select public.delete_measurement($1)',[record.id]);
  await db.exec('reset role;set role service_role');expect(await ingest(sample('Scale',203,'sample-1'))).toEqual({accepted:0,skipped:1,failed:0});
  await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);
  await db.query('select public.revoke_health_device_token()');await db.exec('reset role;set role service_role');expect(await authorize(hash,'d'.repeat(64))).toBe('not_authenticated');
  for(let i=2;i<=60;i++)await authorize('c'.repeat(64));expect(await authorize('c'.repeat(64))).toBe('rate_limited');
 }finally{await db.close()}
},30000);
