import {createClient} from '@supabase/supabase-js';
/** Server-only client for tightly scoped health ingestion RPCs. */
export function createHealthService(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!secret)throw new Error('not_configured');
 return createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
