import {NextResponse,type NextRequest} from 'next/server';
import {createUserClient} from '../../../lib/supabase/server';
import {readBounded} from '../../../lib/http/read-json';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
export async function POST(request:NextRequest){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return NextResponse.json({error:'unsupported_content_type'},{status:415,headers});
 try{const body=await readBounded(request,128);if(body===null||body!=='{}')return NextResponse.json({error:'invalid_request'},{status:400,headers});
  const db=await createUserClient();const {error}=await db.auth.signOut();if(error)return NextResponse.json({error:'sign_out_failed'},{status:503,headers});
  return NextResponse.json({status:'signed_out'},{headers});
 }catch{return NextResponse.json({error:'sign_out_failed'},{status:503,headers})}
}
