import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {expect,it,vi} from 'vitest';
type TestFetchEvent={request:Request;respondWith:(promise:Promise<Response>)=>void};
it('caches only sanitized same-origin public assets, never pages, APIs or authorization headers',async()=>{
 const handlers:Record<string,(event:TestFetchEvent)=>void>={};const put=vi.fn(async()=>{});const cache={match:vi.fn(async()=>undefined),put};const fetcher=vi.fn(async()=>new Response('public bundle',{headers:{'content-type':'application/javascript','x-private-test':'must not persist'}}));
 const context={self:{location:{origin:'https://example.test'},addEventListener:(name:string,fn:(event:TestFetchEvent)=>void)=>{handlers[name]=fn}},caches:{open:async()=>cache},fetch:fetcher,Request,Response,URL};vm.runInNewContext(readFileSync('public/sw.js','utf8'),context);
 for(const path of ['/api/measurements','/','/_next/static/health.json','https://other.test/_next/static/a.js']){let called=false;handlers.fetch({request:new Request(new URL(path,'https://example.test')),respondWith:()=>{called=true}});expect(called).toBe(false)}
 let authorized=false;handlers.fetch({request:new Request('https://example.test/_next/static/a.js',{headers:{authorization:'Bearer synthetic'}}),respondWith:()=>{authorized=true}});expect(authorized).toBe(false);
 let result:Promise<Response>|undefined;handlers.fetch({request:new Request('https://example.test/_next/static/a.js'),respondWith:(p:Promise<Response>)=>{result=p}});await result;expect(put).toHaveBeenCalledOnce();const [key,stored]=put.mock.calls[0] as unknown as [Request,Response];expect(key.headers.has('authorization')).toBe(false);expect(stored.headers.has('x-private-test')).toBe(false);
});
