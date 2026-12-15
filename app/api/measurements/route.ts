import {NextResponse,type NextRequest} from 'next/server';
import {z} from 'zod';
import {createUserClient} from '../../../lib/supabase/server';
import {readBounded} from '../../../lib/http/read-json';
import {MeasurementInput} from '../../../lib/measurements/schema';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
function fail(status:number,error:string){return NextResponse.json({error},{status,headers})}
async function owner(){const db=await createUserClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return null;const result=await db.rpc('is_current_owner');if(result.error||result.data!==true)return null;return {db,user}}
async function body(request:NextRequest){if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw new Error('content_type');const text=await readBounded(request,65536);if(text===null)throw new Error('too_large');return JSON.parse(text)}
export async function GET(request:NextRequest){
 const pageText=request.nextUrl.searchParams.get('page')||'0';if(!/^\d{1,4}$/.test(pageText))return fail(400,'invalid_page');const page=Number(pageText),size=100;
 try{const context=await owner();if(!context)return fail(401,'not_authorized');const {data,error}=await context.db.from('measurements').select('id,observed_at,local_date,timezone,metric,value,unit,source,source_id,origin,original_timestamp,original_unit,manual_override').eq('owner_id',context.user.id).order('observed_at',{ascending:false}).order('id',{ascending:false}).range(page*size,page*size+size);if(error||!data)return fail(503,'service_unavailable');return NextResponse.json({accountId:context.user.id,measurements:data.slice(0,size),nextPage:data.length>size?page+1:null},{headers})}catch{return fail(503,'service_unavailable')}
}
export async function POST(request:NextRequest){
 let raw:unknown;try{raw=await body(request)}catch(e){return fail(e instanceof Error&&e.message==='too_large'?413:400,'invalid_request')}
 const parsed=z.object({measurement:MeasurementInput}).strict().safeParse(raw);if(!parsed.success||parsed.data.measurement.source==='vesync_csv')return fail(400,'invalid_request');
 try{const context=await owner();if(!context)return fail(401,'not_authorized');if(request.headers.get('x-form-account')!==context.user.id)return fail(409,'account_changed');const item=parsed.data.measurement;
   const {data,error}=await context.db.rpc('add_manual_measurement',{p_id:item.id,p_observed_at:item.observedAt,p_timezone:item.timezone,p_metric:item.metric,p_value:item.value,p_unit:item.unit,p_source:item.source,p_source_id:item.sourceId||null,p_original_timestamp:item.originalTimestamp||item.observedAt,p_original_unit:item.originalUnit||item.unit});
  if(error||!data)return fail(400,'write_rejected');return NextResponse.json(data,{headers});
 }catch{return fail(503,'service_unavailable')}
}
const change=z.object({id:z.uuid(),value:z.number().finite().nonnegative().max(1000000)}).strict();
export async function PATCH(request:NextRequest){
 let raw:unknown;try{raw=await body(request)}catch{return fail(400,'invalid_request')}const parsed=change.safeParse(raw);if(!parsed.success)return fail(400,'invalid_request');
 try{const context=await owner();if(!context)return fail(401,'not_authorized');if(request.headers.get('x-form-account')!==context.user.id)return fail(409,'account_changed');const result=await context.db.rpc('edit_measurement',{p_id:parsed.data.id,p_value:parsed.data.value});if(result.error)return fail(400,'write_rejected');if(result.data!==true)return fail(404,'not_found');return NextResponse.json({status:'updated'},{headers});
 }catch{return fail(503,'service_unavailable')}
}
export async function DELETE(request:NextRequest){
 let raw:unknown;try{raw=await body(request)}catch{return fail(400,'invalid_request')}const parsed=z.object({id:z.uuid()}).strict().safeParse(raw);if(!parsed.success)return fail(400,'invalid_request');
 try{const context=await owner();if(!context)return fail(401,'not_authorized');if(request.headers.get('x-form-account')!==context.user.id)return fail(409,'account_changed');const result=await context.db.rpc('delete_measurement',{p_id:parsed.data.id});if(result.error)return fail(400,'write_rejected');if(result.data!==true)return fail(404,'not_found');return NextResponse.json({status:'deleted'},{headers});}catch{return fail(503,'service_unavailable')}
}
