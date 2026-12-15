import 'fake-indexeddb/auto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {expect,it,vi} from 'vitest';
import {clearAccount,listPending} from '../lib/sync/queue';
import {saveSession,syncSessions} from '../lib/sync/session-repository';
const owner='00000000-0000-4000-8000-000000000011',id='10000000-0000-4000-8000-000000000011';
it('replays a lost acknowledgement without duplicating sets and applies the following edit',async()=>{
 const db=new PGlite();await clearAccount(owner);let lost=true;
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon; insert into auth.users values ('${owner}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}'); set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false);`);
  vi.stubGlobal('fetch',vi.fn(async(_url:string,options:RequestInit)=>{
   const request=JSON.parse(options.body as string);const reply=await db.query<{result:unknown}>('select public.apply_workout_session($1,$2,$3,$4::jsonb) as result',[request.operationId,request.sessionId,request.baseRevision,JSON.stringify(request.document)]);
   if(lost){lost=false;throw new Error('synthetic connection loss after commit')}
   return new Response(JSON.stringify(reply.rows[0].result),{status:200});
  }));
  const entry={name:'Synthetic',equipment:'Machine',setting:'',notes:'',skipped:false,exercise:{name:'Synthetic',sets:1,range:'6–8',rest:'90 s',substitute:''},sets:[{weight:'50',reps:'7',rir:'2',done:true}]};
  const session={id,date:'2026-12-15',day:'Tuesday',title:'Lower A',entries:[entry],ended:false,trainer:false,timerEnd:null,cardio:'',pace:'',incline:''};
  await saveSession(owner,session,'America/Chicago');await saveSession(owner,{...session,entries:[{...entry,sets:[{...entry.sets[0],reps:'8'}]}]},'America/Chicago');
  const original=(await listPending(owner))[0].id;expect((await syncSessions(owner)).pending).toBe(2);expect((await listPending(owner))[0].id).toBe(original);
  expect((await syncSessions(owner)).pending).toBe(0);const sets=await db.query<{reps:number}>('select reps from public.workout_sets');expect(sets.rows).toEqual([{reps:8}]);expect((await db.query('select * from public.sync_operations')).rows).toHaveLength(2);
 }finally{vi.unstubAllGlobals();await clearAccount(owner);await db.close()}
},30000);
