import {createHash,randomBytes} from 'node:crypto';
import {NextResponse,type NextRequest} from 'next/server';
import {z} from 'zod';
import {createUserClient} from '../../../lib/supabase/server';
import {readBounded} from '../../../lib/http/read-json';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
function fail(status:number,code:string){return NextResponse.json({error:code},{status,headers})}
async function client(){const db=await createUserClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return null;return db}
export async function GET(){try{const db=await client();if(!db)return fail(401,'not_authenticated');const {data,error}=await db.rpc('health_device_status');if(error)return fail(error.code==='42501'?403:503,error.code==='42501'?'not_authorized':'service_unavailable');if(!data||typeof data!=='object')return fail(503,'service_unavailable');return NextResponse.json({...data,endpointEnabled:process.env.HEALTH_AUTO_EXPORT_ENABLED==='true'},{headers})}catch{return fail(503,'service_unavailable')}}
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported_content_type');
 let value:unknown;try{const body=await readBounded(request,1024);if(body===null)return fail(413,'request_too_large');value=JSON.parse(body)}catch{return fail(400,'invalid_request')}
 const timezone=z.string().min(1).max(128).refine(v=>{try{new Intl.DateTimeFormat('en',{timeZone:v});return true}catch{return false}});const input=z.object({action:z.enum(['rotate','revoke']),timezone:timezone.optional()}).strict().safeParse(value);if(!input.success)return fail(400,'invalid_request');
 try{
  const db=await client();if(!db)return fail(401,'not_authenticated');
  if(input.data.action==='revoke'){const {error}=await db.rpc('revoke_health_device_token');if(error)return fail(error.code==='42501'?403:503,error.code==='42501'?'not_authorized':'service_unavailable');return NextResponse.json({status:'revoked'},{headers})}
  const token=randomBytes(32).toString('base64url');const hash=createHash('sha256').update(token,'utf8').digest('hex');
  const {data,error}=await db.rpc('rotate_health_device_token',{p_hash:hash,p_timezone:input.data.timezone||'America/Chicago'});
  if(error||typeof data!=='string')return fail(error?.code==='42501'?403:503,error?.code==='42501'?'not_authorized':'service_unavailable');
  return NextResponse.json({status:'active',id:data,token},{headers});
 }catch{return fail(503,'service_unavailable')}
}
