import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { processSandboxStripeEvent } from "@/production-draft/stripe-webhook.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const key=process.env.STRIPE_SECRET_KEY, dbUrl=process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.VERCEL_ENV!=="preview" || process.env.YOKUBO_SANDBOX_BILLING_ENABLED!=="true" || dbUrl!=="https://czviflglxvhbmmjdphbm.supabase.co" || !key || !serviceKey) return new Response("Sandbox webhook not configured",{status:503});
  const stripe=new Stripe(key), db=createClient(dbUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
  const result=await processSandboxStripeEvent({env:process.env,body:await request.text(),signature:request.headers.get("stripe-signature"),
    verify:(body,signature,secret)=>stripe.webhooks.constructEvent(body,signature,secret),
    claim:async id=>{const {data,error}=await db.rpc("claim_sandbox_stripe_reconciliation",{p_subscription_id:id});if(error)throw new Error("Claim failed");return typeof data==="string"?data:null;},
    retrieve:id=>stripe.subscriptions.retrieve(id),
    finish:async(id,token,record)=>{const {data,error}=await db.rpc("finish_sandbox_stripe_reconciliation",{p_subscription_id:id,p_token:token,p_user_id:record.user_id,p_customer_id:record.stripe_customer_id,p_price_id:record.stripe_price_id,p_status:record.status,p_trial_end:record.trial_end,p_period_start:record.current_period_start,p_period_end:record.current_period_end,p_cancel:record.cancel_at_period_end});if(error)throw new Error("Save failed");return data===true;}
  });
  return new Response(result.status===200?"Received":"Webhook could not be processed",{status:result.status});
}
