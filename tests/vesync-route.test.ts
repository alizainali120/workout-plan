import {beforeEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const mocks=vi.hoisted(()=>({getUser:vi.fn(),rpc:vi.fn()}));
vi.mock('../lib/supabase/server',()=>({createUserClient:async()=>({auth:{getUser:mocks.getUser},rpc:mocks.rpc})}));
import {POST} from '../app/api/measurements/vesync/route';
const owner='00000000-0000-4000-8000-000000000001',id='10000000-0000-4000-8000-000000000001';
const row={id,wallTime:'2026-12-12T12:43:00',metric:'weight',value:100,unit:'lb',originalUnit:'kg'};
function request(rows:unknown[],preview=true,account=owner){return new NextRequest('https://example.com/api/measurements/vesync',{method:'POST',headers:{'content-type':'application/json','x-form-account':account},body:JSON.stringify({timezone:'America/Chicago',preview,rows})})}
beforeEach(()=>{mocks.getUser.mockReset();mocks.rpc.mockReset()});
it('previews using an owner-verified identity, deterministic fingerprint and Chicago offset',async()=>{mocks.getUser.mockResolvedValue({data:{user:{id:owner}},error:null});mocks.rpc.mockImplementation(async(name:string)=>name==='is_current_owner'?{data:true,error:null}:{data:{new:1,duplicates:0,matched:0,uncertain:0,invalid:0},error:null});const response=await POST(request([row]));expect(response.status).toBe(200);const args=mocks.rpc.mock.calls[1][1];expect(args.p_preview).toBe(true);expect(args.p_rows[0]).toMatchObject({observedAt:'2026-12-12T18:43:00Z',originalTimestamp:'2026-12-12T12:43:00-06:00'});expect(args.p_rows[0].fingerprint).toMatch(/^[a-f0-9]{64}$/)});
it('rejects an account change and reports ambiguous local times without saving',async()=>{mocks.getUser.mockResolvedValue({data:{user:{id:owner}},error:null});mocks.rpc.mockResolvedValue({data:true,error:null});expect((await POST(request([row],false,'other'))).status).toBe(409);const response=await POST(request([{...row,wallTime:'2026-11-01T01:30:00'}],false));expect(await response.json()).toMatchObject({invalid:1,invalidRows:[1],new:0});expect(mocks.rpc).toHaveBeenCalledTimes(1)});
