import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { processLiveStripeEvent } from "@/production-draft/stripe-webhook.mjs";
import { readBoundedBody } from "@/lib/read-bounded-body.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Fail closed until live billing and the matching production database are configured.
export async function POST(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const database = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !serviceKey || database !== "https://pwyvmcjmzfynfcdplmqx.supabase.co" ||
      process.env.VERCEL_ENV !== "production" || process.env.YOKUBO_LIVE_BILLING_ENABLED !== "true") {
    return new Response("Webhook not configured", { status: 503 });
  }
  const stripe = new Stripe(key);
  const admin = createClient(database, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  let body: string;
  try { body = await readBoundedBody(request, 65536); }
  catch { return new Response("Invalid request body", { status: 413 }); }
  const outcome = await processLiveStripeEvent({
    env: process.env, body, signature: request.headers.get("stripe-signature"),
    verify: (body, signature, secret) => stripe.webhooks.constructEvent(body, signature, secret),
    claim: async id => {
      const { data, error } = await admin.rpc("claim_live_stripe_reconciliation", { p_subscription_id: id });
      if (error) throw new Error("Subscription claim failed");
      return typeof data === "string" ? data : null;
    },
    retrieve: id => stripe.subscriptions.retrieve(id, { expand: ["latest_invoice"] }),
    finish: async (id, lease, record) => {
      const { data, error } = await admin.rpc("finish_live_stripe_reconciliation", {
        p_subscription_id: id, p_token: lease, p_user_id: record.user_id,
        p_customer_id: record.stripe_customer_id, p_price_id: record.stripe_price_id,
        p_status: record.status, p_trial_end: record.trial_end,
        p_period_start: record.current_period_start, p_period_end: record.current_period_end,
        p_cancel: record.cancel_at_period_end,
      });
      if (error) throw new Error("Subscription update failed");
      return data === true;
    },
  });
  return new Response(outcome.status === 200 ? "Received" : "Webhook could not be processed", { status: outcome.status });
}
