import {createClient} from '@supabase/supabase-js';
import {maintainWebsiteRateRecords} from '@/production-draft/live-website-maintenance.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  const result=await maintainWebsiteRateRecords({env:process.env,authorization:request.headers.get('authorization'),prune:async()=>{
    const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{autoRefreshToken:false,persistSession:false}});
    const {error}=await db.rpc('prune_live_website_rate'); if(error) throw error;
  }});
  return new Response(result.status===200?'OK':result.status===401?'Unauthorized':'Unavailable',{status:result.status,headers:{'Cache-Control':'no-store'}});
}
