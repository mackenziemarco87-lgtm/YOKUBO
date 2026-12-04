export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { startTestCheckout, syncTestSubscription } from "./actions";

export default async function Plans({ searchParams }: { searchParams: Promise<{ error?: string; checkout?: string; billing?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const state = await searchParams;
  const [{ data: subscriptions, error: subscriptionError }, { data: usage, error: usageError }] = await Promise.all([
    supabase.from("billing_subscriptions").select("stripe_subscription_id,status,stripe_price_id,trial_end,current_period_start,current_period_end").eq("user_id", user.id).in("stripe_price_id", ["price_1UgAJMBuFp984TxnNQJI9Jn7", "price_1UgAMGBuFp984TxniKRD3wxh"]).order("updated_at", { ascending: false }).order("stripe_subscription_id", { ascending: false }),
    supabase.from("ai_usage_periods").select("subscription_id,period_start,units_used").eq("owner_id", user.id).order("period_start", { ascending: false }).limit(50),
  ]);
  const hasActivePlan = subscriptions?.some((subscription) => ["trialing", "active"].includes(subscription.status)) ?? false;
  const now = Date.now();
  const current = subscriptions?.find(s => s.status === "active" || (s.status === "trialing" && s.trial_end && Date.parse(s.trial_end) > now));
  const validPeriod = current?.current_period_start && current?.current_period_end && Date.parse(current.current_period_start) <= now && Date.parse(current.current_period_end) > now;
  const used = current && validPeriod ? usage?.find(u => u.subscription_id === current.stripe_subscription_id && Date.parse(u.period_start) === Date.parse(current.current_period_start))?.units_used ?? 0 : null;
  const allowance = current?.status === "trialing" ? 500 : current?.stripe_price_id === "price_1UgAJMBuFp984TxnNQJI9Jn7" ? 1000 : 3000;
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content">
      <p className="eyebrow">SANDBOX PREVIEW</p>
      <h1>Choose your plan</h1>
      <p className="workspace-lede">Start with 30 days free. Choose Pro or Premium to decide which monthly plan follows your trial. A test card is required.</p>
      <p className="workspace-notice">Sandbox checkout only. No real charges. Workspace access controls are still being built.</p>
      <p className="workspace-notice">Website chat credits are for sandbox testing. Other plan limits and integrations are still being built.</p>
      {state.billing === "synced" && <p className="workspace-notice" role="status">Test subscription refreshed.</p>}
      {state.billing === "error" && <p className="workspace-error" role="alert">Couldn’t refresh the test subscription. Please try again later.</p>}
      {state.checkout === "success" && <p className="workspace-notice">Test checkout completed. Stripe is confirming your subscription; refresh this page if it is not shown yet.</p>}
      {state.checkout === "cancelled" && <p className="workspace-notice">Checkout cancelled. You can choose a plan when ready.</p>}
      {state.error === "subscription" ? <p className="workspace-error" role="alert">Choose a plan and start a sandbox trial before creating a workspace.</p> : state.error && <p className="workspace-error" role="alert">Could not start test checkout. Please check the sandbox setup and try again.</p>}
      <section className="workspace-create-card">
        <h2>Your test subscription</h2>
        {subscriptionError ? <p>Subscription tracking is not configured yet.</p> : subscriptions?.length ? subscriptions.map((subscription, index) => <p key={index}>{subscription.stripe_price_id === "price_1UgAJMBuFp984TxnNQJI9Jn7" ? "Pro" : "Premium"} · {subscription.status}</p>) : <p>No test subscription recorded yet.</p>}
      </section>
      <section className="workspace-create-card"><h2>Website chat test credits</h2>
        {usageError || subscriptionError ? <p>Usage information is not available yet.</p> : !current ? <p>Start a test subscription to see an allowance.</p> : !validPeriod ? <p>Waiting for Stripe to confirm the current billing period.</p> : <><p><strong>{used} / {allowance} credits used</strong></p><p>One successful website chat answer uses one credit. When the allowance runs out, replies pause until the next period. Private agent tests use a separate test limit.</p></>}
        {current && !validPeriod && <form action={syncTestSubscription}><button className="workspace-action" type="submit">Refresh test subscription</button></form>}
      </section>
      {hasActivePlan && <p><Link className="workspace-action" href="/workspace">Continue to your workspaces →</Link></p>}
      <section className="workspace-create-card" aria-labelledby="free-trial-title">
        <h2 id="free-trial-title">30-day Free</h2>
        <p><strong>€0 for the first 30 days</strong></p>
        <p>5 hotel workspaces · 15 team members · 5 AI agents · 500 AI credits during the trial</p>
        <p>Choose Pro or Premium below to start your trial. Your chosen monthly price applies after the trial unless you cancel.</p>
        <a className="workspace-action" href="#paid-plans">Choose a plan to start →</a>
      </section>
      <div id="paid-plans" className="hotel-overview-grid">
        <section className="workspace-create-card"><h2>YOKUBO Pro</h2><p><strong>€25 / month</strong> after the 30-day trial</p><p>7 hotel workspaces · 10 team members · 3 AI agents · 1,000 AI credits per month</p><form action={startTestCheckout}><input type="hidden" name="plan" value="pro" /><button className="workspace-action">Try Pro in sandbox</button></form></section>
        <section className="workspace-create-card"><h2>YOKUBO Premium</h2><p><strong>€49.99 / month</strong> after the 30-day trial</p><p>15 hotel workspaces · 15 team members · 5 AI agents · 3,000 AI credits per month</p><form action={startTestCheckout}><input type="hidden" name="plan" value="premier" /><button className="workspace-action">Try Premium in sandbox</button></form></section>
      </div>
      <Link className="workspace-back" href="/workspace">← Back to workspaces</Link>
    </section>
  </main>;
}

