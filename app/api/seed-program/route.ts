import {NextResponse,type NextRequest} from 'next/server';
import {createUserClient} from '../../../lib/supabase/server';
import {defaultProgramTemplate} from '../../../lib/program';
import {readBounded} from '../../../lib/http/read-json';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
function fail(status:number,error:string){return NextResponse.json({error},{status,headers})}
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported_content_type');
 try{
  const body=await readBounded(request,128);if(body!=='{}')return fail(400,'invalid_request');
  const db=await createUserClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return fail(401,'not_authenticated');
  if(request.headers.get('x-form-account')!==user.id)return fail(409,'account_changed');
  const owner=await db.rpc('is_current_owner');if(owner.error||owner.data!==true)return fail(403,'not_authorized');
  const result=await db.rpc('seed_default_program',{p_definition:defaultProgramTemplate()});
  if(result.error)return fail(503,'seed_failed');return NextResponse.json({status:'ready'},{headers});
 }catch{return fail(503,'service_unavailable')}
}
