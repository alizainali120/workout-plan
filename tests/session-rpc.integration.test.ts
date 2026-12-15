import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { expect,it } from 'vitest';
it('atomically deduplicates session writes and rejects stale revisions and non-owners',async()=>{
 const db=new PGlite(); const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002'; const session='10000000-0000-4000-8000-000000000001';
 const first='20000000-0000-4000-8000-000000000001',stale='20000000-0000-4000-8000-000000000002',second='20000000-0000-4000-8000-000000000003';
 try {
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon; insert into auth.users values ('${owner}'),('${other}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000100_session_write_rpc.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}'); set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false);`);
  const doc={local_date:'2026-12-15',timezone:'America/Chicago',prescription:{title:'Synthetic'},status:'in_progress'};
  const send=async(id:string,revision:number|null,payload=doc)=>{const response=await db.query<{value:{status:string;revision?:number}}>('select public.apply_workout_session($1,$2,$3,$4::jsonb) as value',[id,session,revision,JSON.stringify(payload)]);return response.rows[0].value};
  expect(await send(first,null)).toEqual({status:'applied',revision:1});
  expect(await send(first,null)).toEqual({status:'applied',revision:1});
  await expect(send(first,null,{...doc,status:'completed'})).rejects.toThrow('invalid_operation');
  expect(await send(stale,9)).toEqual({status:'conflict',code:'stale_revision'});
  expect(await send(second,1,{...doc,status:'completed'})).toEqual({status:'applied',revision:2});
  const snapshot={...doc,prescription:{title:'Synthetic',entries:[{name:'Synthetic bench',equipment:'Bar included',setting:'',notes:'',skipped:false,exercise:{sets:1,range:'6–8',rest:'120 s',substitute:''},warmups:[{weight:'20',reps:'5',rir:'',done:true}],sets:[{weight:'40',reps:'8',rir:'2',done:true}]}]}};
  expect(await send('20000000-0000-4000-8000-000000000004',2,snapshot)).toEqual({status:'applied',revision:3});
  expect((await db.query('select * from public.session_exercises')).rows).toHaveLength(1);
  expect((await db.query('select * from public.workout_sets')).rows).toHaveLength(2);
  const invalid={...snapshot,prescription:{title:'Synthetic',entries:[{...snapshot.prescription.entries[0],sets:[{weight:'-1',reps:'8',rir:'2',done:true}]}]}};
  await expect(send('20000000-0000-4000-8000-000000000005',3,invalid)).rejects.toThrow();
  expect((await db.query<{revision:number}>('select revision from public.workout_sessions')).rows[0].revision).toBe(3);
  expect((await db.query('select * from public.workout_sets')).rows).toHaveLength(2);
  await expect(db.exec(`update public.workout_sessions set status='abandoned' where id='${session}'`)).rejects.toThrow();
  await expect(db.exec(`insert into public.sync_operations(id,owner_id,entity_type,entity_id,operation_type,status) values (gen_random_uuid(),'${owner}','session','${session}','put','applied')`)).rejects.toThrow();
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${other}',false); set role authenticated;`);
  await expect(send('20000000-0000-4000-8000-000000000006',null)).rejects.toThrow('not_authorized');
 } finally {await db.close()}
},30000);
