import {NextResponse,type NextRequest} from 'next/server';
import {z} from 'zod';
import {createUserClient} from '../../../lib/supabase/server';
import {readBounded} from '../../../lib/http/read-json';
export const dynamic='force-dynamic';
const credentials=z.object({email:z.email().max(254),password:z.string().min(1).max(1024)}).strict();
function response(status:number,code:string){return NextResponse.json({error:code},{status,headers:{'Cache-Control':'no-store'}})}
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return response(415,'unsupported_content_type');
 let data:unknown;try{const body=await readBounded(request,4096);if(body===null)return response(413,'invalid_request_size');data=JSON.parse(body)}catch{return response(400,'invalid_request')}
 const parsed=credentials.safeParse(data);if(!parsed.success)return response(400,'invalid_request');
 try{
  const supabase=await createUserClient();
  const {error}=await supabase.auth.signInWithPassword(parsed.data);if(error)return response(401,'sign_in_failed');
  const {data:isOwner,error:ownerError}=await supabase.rpc('is_current_owner');
  if(ownerError||isOwner!==true){await supabase.auth.signOut();return response(403,'not_authorized')}
  return NextResponse.json({status:'signed_in'},{headers:{'Cache-Control':'no-store'}});
 }catch{return response(503,'service_unavailable')}
}
