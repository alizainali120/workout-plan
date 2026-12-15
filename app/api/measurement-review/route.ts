import {NextResponse,type NextRequest} from 'next/server';
import {z} from 'zod';
import {createUserClient} from '../../../lib/supabase/server';
import {readBounded} from '../../../lib/http/read-json';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
function fail(status:number,error:string){return NextResponse.json({error},{status,headers})}
async function owner(){const db=await createUserClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return null;const checked=await db.rpc('is_current_owner');return !checked.error&&checked.data===true?{db,user}:null}
export async function GET(){try{const context=await owner();if(!context)return fail(401,'not_authorized');const {data,error}=await context.db.from('measurement_review_flags').select('id,metric,local_date,existing_source,incoming_source').eq('owner_id',context.user.id).eq('status','open').order('created_at',{ascending:false}).limit(100);if(error||!data)return fail(503,'service_unavailable');return NextResponse.json({accountId:context.user.id,flags:data},{headers})}catch{return fail(503,'service_unavailable')}}
export async function PATCH(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported_content_type');
 let raw:unknown;try{const text=await readBounded(request,1024);if(text===null)return fail(413,'request_too_large');raw=JSON.parse(text)}catch{return fail(400,'invalid_request')}
 const input=z.object({id:z.uuid()}).strict().safeParse(raw);if(!input.success)return fail(400,'invalid_request');
 try{const context=await owner();if(!context)return fail(401,'not_authorized');if(request.headers.get('x-form-account')!==context.user.id)return fail(409,'account_changed');const {data,error}=await context.db.from('measurement_review_flags').update({status:'dismissed'}).eq('owner_id',context.user.id).eq('id',input.data.id).select('id');if(error)return fail(400,'write_rejected');if(!data?.length)return fail(404,'not_found');return NextResponse.json({status:'dismissed'},{headers})}catch{return fail(503,'service_unavailable')}
}
