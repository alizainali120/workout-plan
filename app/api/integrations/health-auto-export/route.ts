import {createHash,createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {NextResponse,type NextRequest} from 'next/server';
import {readBounded} from '../../../../lib/http/read-json';
import {parseHealthExport} from '../../../../lib/health/parse';
import {createHealthService} from '../../../../lib/supabase/service';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
function fail(status:number,code:string){return NextResponse.json({error:code},{status,headers})}
export async function POST(request:NextRequest){
 if(process.env.HEALTH_AUTO_EXPORT_ENABLED!=='true')return fail(404,'not_available');
 if(process.env.NODE_ENV==='production'&&request.headers.get('x-forwarded-proto')!=='https')return fail(400,'https_required');
 const auth=request.headers.get('authorization');const token=auth?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];if(!token)return fail(401,'not_authenticated');
 const mode=request.headers.get('x-form-export-mode');if(mode!=='samples'&&mode!=='daily')return fail(400,'invalid_export_mode');
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported_content_type');
 const clientIp=request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()||(process.env.NODE_ENV==='development'?'127.0.0.1':'');
 if(!isIP(clientIp))return fail(503,'service_unavailable');
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;if(!secret)return fail(503,'service_unavailable');
 const tokenHash=createHash('sha256').update(token,'utf8').digest('hex');const ipHash=createHmac('sha256',secret).update(clientIp,'utf8').digest('hex');
 try{
  const db=createHealthService();const {data:authorization,error:authError}=await db.rpc('authorize_health_request',{p_token_hash:tokenHash,p_ip_hash:ipHash});
  if(authError)return fail(503,'service_unavailable');if(!authorization||typeof authorization!=='object'||!('status' in authorization))return fail(503,'service_unavailable');if(authorization.status==='rate_limited')return fail(429,'rate_limited');if(authorization.status!=='ok')return fail(401,'not_authenticated');if(!('timezone' in authorization)||typeof authorization.timezone!=='string')return fail(503,'service_unavailable');const timezone=authorization.timezone;
  let raw:string|null;try{raw=await readBounded(request,524288)}catch{return fail(400,'invalid_json')}if(raw===null)return fail(413,'request_too_large');
  let input:unknown;try{input=JSON.parse(raw)}catch{return fail(400,'invalid_json')}
  let parsed:ReturnType<typeof parseHealthExport>;try{parsed=parseHealthExport(input,{timezone,mode})}catch{return fail(400,'invalid_export')}
  if(parsed.readings.length>1000)return fail(413,'too_many_readings');
  const {data,error}=await db.rpc('ingest_health_readings',{p_token_hash:tokenHash,p_timezone:timezone,p_readings:parsed.readings,p_skipped:parsed.skipped,p_failed:parsed.errors.length});
  if(error||!data||typeof data!=='object')return fail(503,'service_unavailable');
  if('error' in data)return fail(401,'not_authenticated');
  if(!('accepted' in data)||!('skipped' in data)||!('failed' in data)||![data.accepted,data.skipped,data.failed].every(v=>Number.isSafeInteger(v)&&v>=0))return fail(503,'service_unavailable');
  return NextResponse.json({accepted:data.accepted,skipped:data.skipped,failed:data.failed},{headers});
 }catch{return fail(503,'service_unavailable')}
}
