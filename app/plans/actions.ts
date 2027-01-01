"use server";

import Stripe from "stripe";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { beginReservedCheckout, beginSandboxCheckout, recoverUncertainCheckout, recoverExpiredCheckout, recoverSandboxCheckout, recoverUncertainSandboxCheckout } from "@/production-draft/stripe-checkout.mjs";
import { getSandboxBillingConfig } from "@/production-draft/stripe-sandbox-config.mjs";

const prices = {
  pro: "price_1UgAJMBuFp984TxnNQJI9Jn7",
  premier: "price_1UgAMGBuFp984TxniKRD3wxh",
  hotel: "price_1UjOQXBuFp984Txnyd7RKGKZ",
} as const;

export async function startSandboxReservedCheckout(formData: FormData) {
  const raw=formData.get("plan");
  const plan=raw==="premier" ? "premium" : raw;
  if(plan!=="pro" && plan!=="premium" && plan!=="hotel") redirect("/plans?error=plan");
  const config=getSandboxBillingConfig(process.env), key=process.env.STRIPE_SECRET_KEY, dbUrl=process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!config || !key || !dbUrl || !serviceKey) redirect("/plans?error=setup");
  const db=await createClient();
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError || !user?.id || !user.email) redirect("/sign-in");
  const stripe=new Stripe(key), admin=createAdmin(dbUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
  let destination: string|null=null;
  try {
    const [price,records]=await Promise.all([stripe.prices.retrieve(config.prices[plan]),db.from("billing_subscriptions").select("stripe_subscription_id,status").eq("user_id",user.id)]);
    if(records.error) throw new Error("Subscription lookup failed");
    const email=user.email;
    const create=(params:Record<string,unknown>,options:{idempotencyKey:string})=>stripe.checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams,options);
    const attach=async(id:string,token:string,session:string)=>{const {data,error}=await admin.rpc("attach_sandbox_checkout_session",{p_user:id,p_token:token,p_session:session});if(error)throw new Error("Attach failed");return data===true;};
    const begin=async()=>beginSandboxCheckout({env:process.env,plan,user:{id:user.id,email},origin:(await headers()).get("origin"),price,subscriptions:records.data ?? [],
      claim:async(id,params)=>{const {data,error}=await admin.rpc("claim_sandbox_checkout",{p_user:id,p_request:params});if(error)throw new Error("Claim failed");return typeof data==="string"?data:null;},
      create,attach
    });
    const result=await begin();
    if(result.state==="created") destination=result.url ?? null;
    if(result.state==="blocked") {
      const {data,error}=await admin.rpc("read_sandbox_checkout_reservation",{p_user:user.id});
      if(error)throw new Error("Reservation lookup failed");
      const row=Array.isArray(data)?data[0]:null;
      if(row && !row.session_id && row.request_payload?.line_items?.[0]?.price===price.id) {
        const recovered=await recoverUncertainSandboxCheckout({env:process.env,reservation:{...row,user_id:user.id},create,attach});
        if(recovered.state==="recovered" && recovered.session_id) {
          const session=await stripe.checkout.sessions.retrieve(recovered.session_id);
          if(session.id===recovered.session_id && session.livemode===false && session.mode==="subscription" && session.status==="open" && session.client_reference_id===user.id && session.metadata?.reservation_token===row.token) destination=session.url;
        }
      } else if(row?.session_id) {
        const session=await stripe.checkout.sessions.retrieve(row.session_id);
        if(row.request_payload?.line_items?.[0]?.price===price.id && !session.livemode && session.status==="open" && session.client_reference_id===user.id && session.metadata?.reservation_token===row.token) destination=session.url;
        if (!destination) {
          const released=await recoverSandboxCheckout({env:process.env,userId:user.id,reservation:row,session,records:records.data ?? [],
            retrieveSubscription:(id:string)=>stripe.subscriptions.retrieve(id),
            release:async(id:string,token:string,sessionId:string)=>{const {data,error}=await admin.rpc("release_expired_sandbox_checkout",{p_user:id,p_token:token,p_session:sessionId});if(error)throw new Error("Reservation release failed");return data===true;}
          });
          if(released) { const retry=await begin(); if(retry.state==="created") destination=retry.url ?? null; }
        }
      }
    }
  } catch { console.error("Sandbox checkout could not be prepared"); }
  if(!destination) redirect("/plans?error=checkout");
  let url:URL;
  try {url=new URL(destination);}catch{redirect("/plans?error=checkout");}
  if(url.protocol!=="https:" || url.hostname!=="checkout.stripe.com") redirect("/plans?error=checkout");
  redirect(destination);
}

// Separate opt-in keeps incomplete production billing inaccessible by default.
export async function startLiveCheckout(formData: FormData) {
  const plan = formData.get("plan");
  if (plan !== "pro" && plan !== "premium" && plan !== "hotel") redirect("/plans?error=plan");
  const key = process.env.STRIPE_SECRET_KEY, dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.VERCEL_ENV !== "production" || process.env.YOKUBO_LIVE_CHECKOUT_ENABLED !== "true" || !key || !serviceKey || dbUrl !== "https://pwyvmcjmzfynfcdplmqx.supabase.co") redirect("/plans?error=setup");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user?.id || !user.email) redirect("/sign-in");
  const origin = (await headers()).get("origin");
  const stripe = new Stripe(key);
  const admin = createAdmin(dbUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const priceId = { pro: process.env.STRIPE_LIVE_PRICE_PRO, premium: process.env.STRIPE_LIVE_PRICE_PREMIUM, hotel: process.env.STRIPE_LIVE_PRICE_HOTEL }[plan];
  if (!priceId) redirect("/plans?error=setup");
  let destination: string | null = null;
  let expired = false;
  try {
    const [price, lookup] = await Promise.all([stripe.prices.retrieve(priceId), supabase.from("billing_subscriptions").select("status").eq("user_id",user.id)]);
    if (lookup.error) throw new Error("Subscription lookup failed");
    const create = (params: Record<string, unknown>, options: { idempotencyKey: string }) => stripe.checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams, options);
    const attach = async (id: string, token: string, session: string) => {
      const { data, error } = await admin.rpc("attach_live_checkout_session", { p_user:id,p_token:token,p_session:session });
      if (error) throw new Error("Session attachment failed");
      return data === true;
    };
    const result = await beginReservedCheckout({ env:process.env,plan,user:{id:user.id,email:user.email},origin,price,subscriptions:lookup.data ?? [],create,attach,
      claim:async (id,params) => {const {data,error}=await admin.rpc("claim_live_checkout",{p_user:id,p_request:params}); if(error) throw new Error("Reservation failed"); return typeof data === "string" ? data : null;} });
    if (result.state === "created") destination = result.url ?? null;
    if (result.state === "blocked") {
      const {data,error}=await admin.rpc("read_live_checkout_reservation",{p_user:user.id});
      if (error) throw new Error("Reservation lookup failed");
      const row=Array.isArray(data) ? data[0] : null;
      // Never resume an existing checkout for a different plan than the one selected.
      if (row?.request_payload?.line_items?.[0]?.price !== price.id) throw new Error("Existing checkout is for a different plan");
      if (row && !row.session_id) {
        const recovered=await recoverUncertainCheckout({env:process.env,reservation:{...row,user_id:user.id},create,attach});
        if (recovered.state === "recovered" && recovered.session_id) {
          const session=await stripe.checkout.sessions.retrieve(recovered.session_id);
          if (session.status === "open" && session.client_reference_id === user.id) destination=session.url;
        }
      } else if (row?.session_id) {
        const session=await stripe.checkout.sessions.retrieve(row.session_id);
        if (session.livemode && session.status === "open" && session.client_reference_id === user.id && session.metadata?.reservation_token === row.token) destination=session.url;
        if (session.id === row.session_id && session.client_reference_id === user.id && session.metadata?.reservation_token === row.token) {
          expired=await recoverExpiredCheckout({ env:process.env, session, release:async (id,token,sessionId) => {
            const {data,error}=await admin.rpc("release_expired_live_checkout",{p_user:id,p_token:token,p_session:sessionId});
            if (error) throw new Error("Reservation release failed");
            return data === true;
          }});
        }
      }
    }
  } catch { console.error("Live checkout could not be prepared"); }
  if (expired) redirect("/plans?error=checkout_expired");
  if (!destination) redirect("/plans?error=checkout");
  let checkoutUrl: URL;
  try { checkoutUrl=new URL(destination); } catch { redirect("/plans?error=checkout"); }
  if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") redirect("/plans?error=checkout");
  redirect(destination);
}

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

