import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {expect,it} from 'vitest';
import {defaultProgramTemplate} from '../lib/program';
it('seeds once, appends versions, rejects stale edits and protects version history',async()=>{
 const db=new PGlite(),owner='00000000-0000-4000-8000-000000000061',other='00000000-0000-4000-8000-000000000062';try{
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;insert into auth.users values ('${owner}'),('${other}');`);
  for(const file of ['20261215000000_private_data.sql','20261215000600_program_versions.sql'])await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(`insert into private.owner_access(user_id) values ('${owner}');set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);
  const original=defaultProgramTemplate();const changed={...original,warmup:'Synthetic change'};
  await db.query('select public.seed_default_program($1::jsonb)',[JSON.stringify(original)]);await db.query('select public.seed_default_program($1::jsonb)',[JSON.stringify(changed)]);
  expect((await db.query('select * from public.program_templates')).rows).toHaveLength(1);
  const save=async(version:number)=>(await db.query<{value:unknown}>('select public.save_program_version($1,$2::jsonb) as value',[version,JSON.stringify(changed)])).rows[0].value;
  expect(await save(1)).toEqual({status:'saved',version:2});expect(await save(1)).toEqual({status:'conflict'});
  const versions=await db.query<{version:number;definition:{warmup:string}}>('select version,definition from public.program_templates order by version');expect(versions.rows[0].definition.warmup).toBe(original.warmup);expect(versions.rows[1].definition.warmup).toBe('Synthetic change');
  await expect(db.exec("update public.program_templates set definition='{}'")).rejects.toThrow();
  await db.exec(`reset role;select set_config('request.jwt.claim.sub','${other}',false);set role authenticated;`);await expect(save(2)).rejects.toThrow('not_authorized');
 }finally{await db.close()}
},30000);
