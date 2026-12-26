import type {createClient} from '@supabase/supabase-js';
export function runNotificationJob(options:{createClient:typeof createClient}):Promise<{state:string}>;
