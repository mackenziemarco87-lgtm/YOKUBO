import Stripe from "stripe";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const origin = "https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app";
const go = (path: string) => Response.redirect(new URL(path, origin), 303);

// Reconcile a completed card setup when its owner returns from Stripe. The
// signed webhook can also activate it; the database operation is one-time.
export async function GET(request: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const id = new URL(request.url).searchParams.get("session_id");
  if (process.env.VERCEL_ENV !== "preview" || !key || (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) || dbUrl !== "https://czviflglxvhbmmjdphbm.supabase.co" || !serviceKey || !id || !/^cs_test_[A-Za-z0-9]+$/.test(id)) return go("/plans?trial=error");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return go("/sign-in");
  try {
    const stripe = new Stripe(key);
    const session = await stripe.checkout.sessions.retrieve(id);
    const customer = typeof session.customer === "string" ? session.customer : session.customer?.id;
    const setupId = typeof session.setup_intent === "string" ? session.setup_intent : session.setup_intent?.id;
    if (session.livemode || session.mode !== "setup" || session.status !== "complete" || session.payment_method_types?.length !== 1 || session.payment_method_types[0] !== "card" || session.metadata?.purpose !== "separate_free_trial" || session.metadata.supabase_user_id !== user.id || session.client_reference_id !== user.id || !customer || !setupId || !session.created || session.created * 1000 < Date.now() - 48 * 60 * 60 * 1000) return go("/plans?trial=error");
    const setup = await stripe.setupIntents.retrieve(setupId);
    const setupCustomer = typeof setup.customer === "string" ? setup.customer : setup.customer?.id;
    if (setup.livemode || setup.status !== "succeeded" || !setup.payment_method || setupCustomer !== customer) return go("/plans?trial=error");
    const admin = createAdmin(dbUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: started, error } = await admin.rpc("start_sandbox_free_trial", { target_user: user.id, stripe_customer: customer, checkout_session: session.id, started_at: new Date().toISOString() });
    if (error) return go("/plans?trial=error");
    if (!started) {
      const { data: existing } = await supabase.from("billing_subscriptions").select("stripe_subscription_id").eq("user_id", user.id).eq("trial_checkout_session_id", session.id).maybeSingle();
      if (!existing) return go("/plans?trial=error");
    }
    return go("/plans?trial=success");
  } catch { return go("/plans?trial=error"); }
}

