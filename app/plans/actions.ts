"use server";

import Stripe from "stripe";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdmin } from "@supabase/supabase-js";

const prices = {
  pro: "price_1UgAJMBuFp984TxnNQJI9Jn7",
  premier: "price_1UgAMGBuFp984TxniKRD3wxh",
  hotel: "price_1UjOQXBuFp984Txnyd7RKGKZ",
} as const;

export async function startTestCheckout(formData: FormData) {
  const plan = formData.get("plan");
  if (plan !== "pro" && plan !== "premier" && plan !== "hotel") redirect("/plans?error=plan");
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !key.startsWith("sk_test_") && !key.startsWith("rk_test_")) redirect("/plans?error=setup");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user?.id || !user.email) redirect("/sign-in");
  const { data: records, error: recordsError } = await supabase.from("billing_subscriptions").select("stripe_customer_id,status,trial_end,stripe_price_id").eq("user_id", user.id).order("updated_at", { ascending: false });
  if (recordsError) redirect("/plans?error=setup");
  const active = records?.some(record => record.status === "active" || (record.status === "trialing" && record.trial_end && Date.parse(record.trial_end) > Date.now()));
  if (active) redirect("/plans?error=active");
  const trialCustomer = records?.find(record => record.stripe_price_id === "sandbox_free_trial")?.stripe_customer_id;

  const allowedOrigin = "https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app";
  const requestHeaders = await headers();
  if (requestHeaders.get("origin") !== allowedOrigin) redirect("/plans?error=origin");

  const stripe = new Stripe(key);
  let checkoutUrl: string | null = null;
  try {
    const price = await stripe.prices.retrieve(prices[plan]);
    const expected = plan === "pro" ? 2500 : plan === "hotel" ? 4500 : 4999;
    if (!price.active || price.currency !== "eur" || price.unit_amount !== expected || price.recurring?.interval !== "month" || price.livemode) {
      redirect("/plans?error=price");
    }
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_collection: "always",
      ...(trialCustomer ? { customer: trialCustomer } : { customer_email: user.email }),
      client_reference_id: user.id,
      line_items: [{ price: price.id, quantity: 1 }],
      subscription_data: { metadata: { supabase_user_id: user.id } },
      success_url: allowedOrigin + "/plans?checkout=success",
      cancel_url: allowedOrigin + "/plans?checkout=cancelled",
    });
    checkoutUrl = session.url;
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Sandbox checkout creation failed");
  }
  if (!checkoutUrl) redirect("/plans?error=checkout");
  redirect(checkoutUrl);
}

export async function startFreeTrial() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (process.env.VERCEL_ENV !== "preview" || !key || (!key.startsWith("sk_test_") && !key.startsWith("rk_test_"))) redirect("/plans?error=setup");
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user?.id || !user.email) redirect("/sign-in");
  const { data: records, error } = await supabase.from("billing_subscriptions").select("stripe_price_id,status,trial_end").eq("user_id", user.id);
  if (error) redirect("/plans?error=setup");
  if (records?.some(record => record.stripe_price_id === "sandbox_free_trial")) redirect("/plans?error=trial_used");
  if (records?.some(record => record.status === "active" || (record.status === "trialing" && record.trial_end && Date.parse(record.trial_end) > Date.now()))) redirect("/plans?error=active");
  const allowedOrigin = "https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app";
  if ((await headers()).get("origin") !== allowedOrigin) redirect("/plans?error=origin");
  let url: string | null = null;
  try {
    const stripe = new Stripe(key);
    const customer = await stripe.customers.create({ email: user.email, metadata: { supabase_user_id: user.id } }, { idempotencyKey: `sandbox-free-trial-${user.id}` });
    const session = await stripe.checkout.sessions.create({
      mode: "setup", currency: "eur", payment_method_types: ["card"], customer: customer.id,
      client_reference_id: user.id, metadata: { purpose: "separate_free_trial", supabase_user_id: user.id },
      success_url: allowedOrigin + "/api/stripe/trial-return?session_id={CHECKOUT_SESSION_ID}", cancel_url: allowedOrigin + "/plans?checkout=cancelled",
    });
    url = session.url;
  } catch { console.error("Sandbox trial setup failed"); }
  if (!url) redirect("/plans?error=checkout");
  redirect(url);
}

// Refreshes only the signed-in owner's existing test subscription. It never creates a charge.
export async function syncTestSubscription() {
  const key = process.env.STRIPE_SECRET_KEY;
  const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.VERCEL_ENV !== "preview" || !key || (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) || dbUrl !== "https://czviflglxvhbmmjdphbm.supabase.co" || !serviceKey) redirect("/plans?billing=error");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data: records, error: lookupError } = await supabase.from("billing_subscriptions").select("stripe_subscription_id,status,trial_end").eq("user_id", user.id).in("stripe_price_id", Object.values(prices)).order("updated_at", { ascending: false }).order("stripe_subscription_id", { ascending: false }).limit(25);
  const existing = records?.find(record => record.status === "active" || (record.status === "trialing" && record.trial_end && Date.parse(record.trial_end) > Date.now()));
  if (lookupError || !existing) redirect("/plans?billing=error");
  let success = false;
  try {
    const subscription = await new Stripe(key).subscriptions.retrieve(existing.stripe_subscription_id);
    const item = subscription.items.data[0];
    if (!subscription.livemode && subscription.metadata.supabase_user_id === user.id && subscription.items.data.length === 1 && item && Object.values(prices).includes(item.price.id as (typeof prices)[keyof typeof prices]) && Number.isFinite(item.current_period_start) && Number.isFinite(item.current_period_end)) {
      const admin = createAdmin(dbUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
      const { error } = await admin.from("billing_subscriptions").upsert({ stripe_subscription_id: subscription.id, user_id: user.id, stripe_customer_id: typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id, stripe_price_id: item.price.id, status: subscription.status, trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null, current_period_start: new Date(item.current_period_start * 1000).toISOString(), current_period_end: new Date(item.current_period_end * 1000).toISOString(), cancel_at_period_end: subscription.cancel_at_period_end, updated_at: new Date().toISOString() }, { onConflict: "stripe_subscription_id" });
      success = !error;
    }
  } catch { success = false; }
  redirect(`/plans?billing=${success ? "synced" : "error"}`);
}

