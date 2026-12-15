import { NextResponse, type NextRequest } from 'next/server';
import { createUserClient } from '../../../lib/supabase/server';
import { SessionOperation } from '../../../lib/sync/validate';
import { readBounded } from '../../../lib/http/read-json';
export const dynamic='force-dynamic';
const maxBytes=32768;
function error(status:number,code:string){return NextResponse.json({error:code},{status,headers:{'Cache-Control':'no-store'}})}
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error(415,'unsupported_content_type');
 let body:unknown;try{const raw=await readBounded(request,maxBytes);if(raw===null)return error(413,'request_too_large');body=JSON.parse(raw)}catch{return error(400,'invalid_json')}
 const parsed=SessionOperation.safeParse(body);if(!parsed.success)return error(400,'invalid_request');
 try{
  const supabase=await createUserClient();const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)return error(401,'not_authenticated');
  if(request.headers.get('x-form-account')!==user.id)return error(409,'account_changed');
  const operation=parsed.data;
  const {data,error:databaseError}=await supabase.rpc('apply_workout_session',{p_operation_id:operation.operationId,p_session_id:operation.sessionId,p_base_revision:operation.baseRevision,p_document:operation.document});
  if(databaseError)return error(databaseError.code==='42501'?403:400,databaseError.code==='42501'?'not_authorized':'write_rejected');
  if(!data || typeof data!=='object'||!('status' in data))return error(502,'invalid_upstream_response');
  if(data.status==='conflict')return NextResponse.json({status:'conflict',code:'stale_revision'},{status:409,headers:{'Cache-Control':'no-store'}});
  if(data.status!=='applied'||typeof data.revision!=='number')return error(502,'invalid_upstream_response');
  return NextResponse.json({status:'applied',revision:data.revision},{headers:{'Cache-Control':'no-store'}});
 }catch{return error(503,'service_unavailable')}
}
/** Returns only sessions belonging to the verified, provisioned owner. */
export async function GET(request:NextRequest){
 const pageText=request.nextUrl.searchParams.get('page')||'0';if(!/^\d{1,5}$/.test(pageText))return error(400,'invalid_page');
 const page=Number(pageText),size=100;if(page>9999)return error(400,'invalid_page');
 try{
  const supabase=await createUserClient();const {data:{user},error:authError}=await supabase.auth.getUser();if(authError||!user)return error(401,'not_authenticated');
  const {data:owner,error:ownerError}=await supabase.rpc('is_current_owner');if(ownerError||owner!==true)return error(403,'not_authorized');
  const {data,error:dbError}=await supabase.from('workout_sessions').select('id,local_date,timezone,prescription,status,trainer_led,notes,started_at,ended_at,rest_end_at,revision').eq('owner_id',user.id).order('started_at',{ascending:false}).order('id',{ascending:false}).range(page*size,page*size+size);
  if(dbError||!data)return error(503,'service_unavailable');
  return NextResponse.json({accountId:user.id,sessions:data.slice(0,size),nextPage:data.length>size?page+1:null},{headers:{'Cache-Control':'no-store'}});
 }catch{return error(503,'service_unavailable')}
}
