import {createHash} from 'node:crypto';
import {NextResponse,type NextRequest} from 'next/server';
import {z} from 'zod';
import {createUserClient} from '../../../../lib/supabase/server';
import {readBounded} from '../../../../lib/http/read-json';
import {measurementUnits,resolveWallTime} from '../../../../lib/measurements/schema';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
const metric=z.enum(['weight','body_fat','home_skeletal_muscle_percent','home_muscle_mass','body_water','bone_mass','bmi']);
const row=z.object({id:z.uuid(),wallTime:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/),metric,value:z.number().finite().nonnegative().max(1000000),unit:z.string().max(16),originalUnit:z.string().max(20)}).strict().superRefine((value,ctx)=>{if(measurementUnits[value.metric]!==value.unit||(value.unit==='%'&&value.value>100))ctx.addIssue({code:'custom',message:'Invalid unit or value.'})});
const input=z.object({timezone:z.string().min(1).max(128),preview:z.boolean(),rows:z.array(row).min(1).max(500)}).strict();
function fail(status:number,error:string){return NextResponse.json({error},{status,headers})}
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported_content_type');
 let raw:unknown;try{const text=await readBounded(request,524288);if(text===null)return fail(413,'request_too_large');raw=JSON.parse(text)}catch{return fail(400,'invalid_request')}
 const parsed=input.safeParse(raw);if(!parsed.success)return fail(400,'invalid_request');
 try{
  const db=await createUserClient();const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)return fail(401,'not_authenticated');if(request.headers.get('x-form-account')!==user.id)return fail(409,'account_changed');
  const {data:owner,error:ownerError}=await db.rpc('is_current_owner');if(ownerError||owner!==true)return fail(403,'not_authorized');
  const rows=[];const invalidRows:number[]=[];
  for(const [index,item] of parsed.data.rows.entries()){
   try{const observed=resolveWallTime(item.wallTime,parsed.data.timezone);const fingerprint=createHash('sha256').update(JSON.stringify([item.metric,observed.instant,item.value.toFixed(4),item.unit])).digest('hex');rows.push({id:item.id,observedAt:observed.instant,metric:item.metric,value:item.value,unit:item.unit,fingerprint,originalTimestamp:`${item.wallTime}${observed.offset}`,originalUnit:item.originalUnit})}catch{invalidRows.push(index+1)}
  }
  if(!rows.length)return NextResponse.json({new:0,duplicates:0,matched:0,uncertain:0,invalid:invalidRows.length,invalidRows},{headers});
  const {data,error}=await db.rpc('import_vesync_measurements',{p_timezone:parsed.data.timezone,p_rows:rows,p_preview:parsed.data.preview});
  if(error||!data||typeof data!=='object')return fail(400,'import_rejected');
  const counts=['new','duplicates','matched','uncertain','invalid'] as const;if(counts.some(key=>!(key in data)||!Number.isSafeInteger(data[key])||data[key]<0))return fail(502,'invalid_upstream_response');
  return NextResponse.json({new:data.new,duplicates:data.duplicates,matched:data.matched,uncertain:data.uncertain,invalid:data.invalid+invalidRows.length,invalidRows},{headers});
 }catch{return fail(503,'service_unavailable')}
}
