import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/** Uses only the publishable key and the requesting user's cookies; never a service key. */
export async function createUserClient() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw new Error('not_configured');
 const cookieStore=await cookies();
 return createServerClient(url,key,{cookies:{
  getAll(){return cookieStore.getAll()},
  setAll(values){for(const {name,value,options} of values)cookieStore.set(name,value,options)},
 }});
}
