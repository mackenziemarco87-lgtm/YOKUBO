import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {handleStandaloneLiveWebhook} from '../../lib/standalone-live-webhook.mjs';

export const config={api:{bodyParser:false}};
export default function handler(req,res) {
  return handleStandaloneLiveWebhook(req,res,{
    env:process.env,
    makeStripe:key=>new Stripe(key),
    makeDb:(url,key)=>createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}}),
  });
}
