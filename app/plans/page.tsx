export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { startFreeTrial, startTestCheckout, syncTestSubscription } from "./actions";

export default async function Plans({ searchParams }: { searchParams: Promise<{ error?: string; checkout?: string; billing?: string; trial?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const state = await searchParams;
  const [{ data: subscriptions, error: subscriptionError }, { data: usage, error: usageError }] = await Promise.all([
    supabase.from("billing_subscriptions").select("stripe_subscription_id,status,stripe_price_id,trial_end,current_period_start,current_period_end").eq("user_id", user.id).in("stripe_price_id", ["price_1UgAJMBuFp984TxnNQJI9Jn7", "price_1UgAMGBuFp984TxniKRD3wxh", "price_1UjOQXBuFp984Txnyd7RKGKZ", "sandbox_free_trial"]).order("updated_at", { ascending: false }).order("stripe_subscription_id", { ascending: false }),
    supabase.from("ai_usage_periods").select("subscription_id,period_start,units_used").eq("owner_id", user.id).order("period_start", { ascending: false }).limit(50),
  ]);
  const now = Date.now();
  const current = subscriptions?.find(s => (s.status === "active" && s.stripe_price_id !== "sandbox_free_trial") || (s.status === "trialing" && s.trial_end && Date.parse(s.trial_end) > now));
  const hasActivePlan = Boolean(current);
  const trialUsed = subscriptions?.some(s => s.stripe_price_id === "sandbox_free_trial") ?? false;
  const validPeriod = current?.current_period_start && current?.current_period_end && Date.parse(current.current_period_start) <= now && Date.parse(current.current_period_end) > now;
  const used = current && validPeriod ? usage?.find(u => u.subscription_id === current.stripe_subscription_id && Date.parse(u.period_start) === Date.parse(current.current_period_start))?.units_used ?? 0 : null;
  const allowance = current?.stripe_price_id === "sandbox_free_trial" ? 200 : current?.status === "trialing" ? 500 : ["price_1UgAJMBuFp984TxnNQJI9Jn7", "price_1UjOQXBuFp984Txnyd7RKGKZ"].includes(current?.stripe_price_id ?? "") ? 1000 : 3000;
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content">
      <p className="eyebrow">SANDBOX PREVIEW</p>
      <h1>Choose your plan</h1>
      <p className="workspace-lede">Start a separate 30-day free trial with a test card. When it ends, choose Pro, Premium or Hotel if you want to continue.</p>
      <p className="workspace-notice">Sandbox checkout only. No real charges. Workspace access controls are still being built.</p>
      <p className="workspace-notice">Website chat credits are for sandbox testing. Other plan limits and integrations are still being built.</p>
      {state.billing === "synced" && <p className="workspace-notice" role="status">Test subscription refreshed.</p>}
      {state.billing === "error" && <p className="workspace-error" role="alert">Couldn’t refresh the test subscription. Please try again later.</p>}
      {state.checkout === "success" && <p className="workspace-notice">Test checkout completed. Stripe is confirming your subscription; refresh this page if it is not shown yet.</p>}
      {state.trial === "success" && <p className="workspace-notice" role="status">Card setup completed. Stripe is confirming your free trial; refresh this page if it is not shown yet.</p>}
      {state.trial === "error" && <p className="workspace-error" role="alert">Could not confirm the test card setup. Please try again or contact support.</p>}
      {state.checkout === "cancelled" && <p className="workspace-notice">Checkout cancelled. You can choose a plan when ready.</p>}
      {state.error === "subscription" ? <p className="workspace-error" role="alert">Start a test trial or choose a paid plan before creating a workspace.</p> : state.error === "trial_used" ? <p className="workspace-error" role="alert">This account has already used its free trial. Choose a paid plan to continue.</p> : state.error === "active" ? <p className="workspace-error" role="alert">This account already has an active test trial or plan.</p> : state.error && <p className="workspace-error" role="alert">Could not start test checkout. Please check the sandbox setup and try again.</p>}
      <section className="workspace-create-card">
        <h2>Your test subscription</h2>
        {subscriptionError ? <p>Subscription tracking is not configured yet.</p> : subscriptions?.length ? subscriptions.map((subscription, index) => <p key={index}>{subscription.stripe_price_id === "sandbox_free_trial" ? "30-day Free" : subscription.stripe_price_id === "price_1UgAJMBuFp984TxnNQJI9Jn7" ? "Pro" : subscription.stripe_price_id === "price_1UjOQXBuFp984Txnyd7RKGKZ" ? "Hotel" : "Premium"} · {subscription.stripe_price_id === "sandbox_free_trial" && subscription.trial_end && Date.parse(subscription.trial_end) <= now ? "ended" : subscription.status}</p>) : <p>No test subscription recorded yet.</p>}
      </section>
      <section id="ai-credits" className="workspace-create-card"><h2>AI test credits</h2>
        {usageError || subscriptionError ? <p>Usage information is not available yet.</p> : !current ? <p>{trialUsed ? "Your free trial has ended. Choose Pro or Premium to continue with a new monthly allowance." : "Start a test subscription to see an allowance."}</p> : !validPeriod ? <p>Waiting for Stripe to confirm the current billing period.</p> : <><p><strong>{used} / {allowance} credits used</strong></p><p>Each successful AI answer in an agent test or website chat uses one credit. {current.stripe_price_id === "sandbox_free_trial" ? "If you use all 200 credits, AI replies pause for the rest of the trial. Choose a paid plan after the trial ends to continue." : "If you use all your credits, AI replies pause until the next billing period."}</p></>}
        {current && !validPeriod && <form action={syncTestSubscription}><button className="workspace-action" type="submit">Refresh test subscription</button></form>}
      </section>
      {hasActivePlan && <p><Link className="workspace-action" href="/workspace">Continue to your workspaces →</Link></p>}
      <section className="workspace-create-card" aria-labelledby="free-trial-title">
        <h2 id="free-trial-title">30-day Free</h2>
        <p><strong>€0 for the first 30 days</strong></p>
        <p>2 workspaces · 5 team members · 3 AI agents · 200 AI credits during the trial</p>
        <p>A card is required and will be securely saved by Stripe for future use. No paid plan starts automatically; choose one after your trial if you want to continue.</p>
        <form action={startFreeTrial}><button className="workspace-action" disabled={hasActivePlan || trialUsed}>Start free trial in sandbox</button></form>
        {trialUsed && !hasActivePlan && <p>This account has already used its free trial.</p>}
      </section>
      <div id="paid-plans" className="hotel-overview-grid">
        <section className="workspace-create-card"><h2>YOKUBO Pro</h2><p><strong>€25 / month</strong></p><p>7 workspaces · 10 team members · 3 AI agents · 1,000 AI credits per month</p><form action={startTestCheckout}><input type="hidden" name="plan" value="pro" /><button className="workspace-action" disabled={hasActivePlan}>Choose Pro in sandbox</button></form></section>
        <section className="workspace-create-card"><h2>YOKUBO Premium</h2><p><strong>€49.99 / month</strong></p><p>15 workspaces · 15 team members · 5 AI agents · 3,000 AI credits per month</p><form action={startTestCheckout}><input type="hidden" name="plan" value="premier" /><button className="workspace-action" disabled={hasActivePlan}>Choose Premium in sandbox</button></form></section>
        <section className="workspace-create-card"><h2>YOKUBO Hotel</h2><p><strong>€45 / month</strong></p><p>3 hotel workspaces · 32 team members including the owner · 3 AI agents · 1,000 AI credits per month</p><p>Hotel tools and integrations are still being built.</p><form action={startTestCheckout}><input type="hidden" name="plan" value="hotel" /><button className="workspace-action" disabled={hasActivePlan}>Choose Hotel in sandbox</button></form></section>
      </div>
      <Link className="workspace-back" href="/workspace">← Back to workspaces</Link>
    </section>
  </main>;
}

