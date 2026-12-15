import {NextResponse,type NextRequest} from 'next/server';
import {z} from 'zod';
import {createUserClient} from '../../../lib/supabase/server';
import {readBounded} from '../../../lib/http/read-json';
import {ProgramSchema} from '../../../lib/programming/schema';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
function fail(status:number,error:string){return NextResponse.json({error},{status,headers})}
async function owner(){const db=await createUserClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return null;const checked=await db.rpc('is_current_owner');return !checked.error&&checked.data===true?{db,user}:null}
export async function GET(){try{const context=await owner();if(!context)return fail(401,'not_authorized');const {data,error}=await context.db.from('program_templates').select('version,definition').eq('owner_id',context.user.id).order('version',{ascending:false}).limit(1).maybeSingle();if(error||!data)return fail(503,'program_unavailable');const parsed=ProgramSchema.safeParse(data.definition);if(!parsed.success||parsed.data.version!==data.version)return fail(503,'invalid_program');return NextResponse.json({accountId:context.user.id,program:parsed.data},{headers})}catch{return fail(503,'service_unavailable')}}
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported_content_type');let raw:unknown;try{const text=await readBounded(request,65536);if(text===null)return fail(413,'request_too_large');raw=JSON.parse(text)}catch{return fail(400,'invalid_request')}
 const parsed=z.object({baseVersion:z.number().int().positive().max(1000000),definition:ProgramSchema}).strict().safeParse(raw);if(!parsed.success||parsed.data.baseVersion!==parsed.data.definition.version)return fail(400,'invalid_program');
 try{const context=await owner();if(!context)return fail(401,'not_authorized');if(request.headers.get('x-form-account')!==context.user.id)return fail(409,'account_changed');const result=await context.db.rpc('save_program_version',{p_base_version:parsed.data.baseVersion,p_definition:parsed.data.definition});if(result.error||!result.data)return fail(400,'write_rejected');if(result.data.status==='conflict')return fail(409,'stale_version');if(result.data.status!=='saved'||!Number.isSafeInteger(result.data.version))return fail(502,'invalid_response');return NextResponse.json({status:'saved',version:result.data.version},{headers})}catch{return fail(503,'service_unavailable')}
}
