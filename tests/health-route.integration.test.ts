import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {NextRequest} from 'next/server';
import {expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../lib/supabase/service',()=>({createHealthService:()=>({rpc:state.rpc})}));
import {POST} from '../app/api/integrations/health-auto-export/route';
const owner='00000000-0000-4000-8000-000000000021',token='A'.repeat(43),hash=createHash('sha256').update(token).digest('hex');
it('ingests documented JSON once, rejects replay duplicates, and rejects a revoked token',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;insert into auth.users values ('${owner}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql','20261215000200_health_device_tokens.sql','20261215000300_health_ingestion.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}');set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);await db.query('select public.rotate_health_device_token($1)',[hash]);await db.exec('reset role;set role service_role');
  state.rpc.mockImplementation(async(name:string,args:Record<string,unknown>)=>{try{const query=name==='authorize_health_request'?'select public.authorize_health_request($1,$2) as value':'select public.ingest_health_readings($1,$2,$3::jsonb,$4,$5) as value';const params=name==='authorize_health_request'?[args.p_token_hash,args.p_ip_hash]:[args.p_token_hash,args.p_timezone,JSON.stringify(args.p_readings),args.p_skipped,args.p_failed];const result=await db.query<{value:unknown}>(query,params);return {data:result.rows[0].value,error:null}}catch{return {data:null,error:{code:'synthetic_error'}}}});
  vi.stubEnv('HEALTH_AUTO_EXPORT_ENABLED','true');vi.stubEnv('SUPABASE_SECRET_KEY','synthetic-server-secret');vi.stubEnv('NODE_ENV','production');
  const body={data:{metrics:[{name:'body_mass',units:'kg',data:[{date:'2026-03-08 01:59:00 -0600',qty:100,source:'Synthetic scale'},{date:'2026-03-08 03:01:00 -0500',qty:101,source:'Synthetic scale'}]},{name:'heart_rate',units:'count/min',data:[{date:'2026-03-08 03:01:00 -0500',qty:75}]}]}};
  const request=()=>new NextRequest('https://example.com/api/integrations/health-auto-export',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`,'x-form-export-mode':'samples','x-vercel-forwarded-for':'192.0.2.1','x-forwarded-proto':'https'},body:JSON.stringify(body)});
  expect(await (await POST(request())).json()).toEqual({accepted:2,skipped:1,failed:0});expect(await (await POST(request())).json()).toEqual({accepted:0,skipped:3,failed:0});
  await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);expect((await db.query('select * from public.measurements')).rows).toHaveLength(2);await db.query('select public.revoke_health_device_token()');await db.exec('reset role;set role service_role');expect((await POST(request())).status).toBe(401);
 }finally{vi.unstubAllEnvs();state.rpc.mockReset();await db.close()}
},30000);
