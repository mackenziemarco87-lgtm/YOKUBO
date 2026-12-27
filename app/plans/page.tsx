export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { startFreeTrial, startSandboxReservedCheckout, syncTestSubscription } from "./actions";
import { getSandboxBillingConfig } from "@/production-draft/stripe-sandbox-config.mjs";
import { LivePlans } from "./live-plans";
import "./plans.css";

export default async function Plans({ searchParams }: { searchParams: Promise<{ error?: string; checkout?: string; billing?: string; trial?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const state = await searchParams;
  if (process.env.VERCEL_ENV === "production") return <LivePlans user={user} state={state} />;
  const sandboxCheckoutReady = Boolean(getSandboxBillingConfig(process.env));
  const checkout = startSandboxReservedCheckout;
  const [{ data: subscriptions, error: subscriptionError }, { data: usage, error: usageError }] = await Promise.all([
    supabase.from("billing_subscriptions").select("stripe_subscription_id,status,stripe_price_id,trial_end,current_period_start,current_period_end").eq("user_id", user.id).in("stripe_price_id", ["price_1UgAJMBuFp984TxnNQJI9Jn7", "price_1UgAMGBuFp984TxniKRD3wxh", "price_1UjOQXBuFp984Txnyd7RKGKZ", "price_1UqARdBuFp984Txnise3AvdP", "price_1UqARrBuFp984TxngLWVBMMl", "sandbox_free_trial"]).order("updated_at", { ascending: false }).order("stripe_subscription_id", { ascending: false }),
    supabase.from("ai_usage_periods").select("subscription_id,period_start,units_used").eq("owner_id", user.id).order("period_start", { ascending: false }).limit(50),
  ]);
  const now = Date.now();
  const current = subscriptions?.find(s => (s.status === "active" && s.stripe_price_id !== "sandbox_free_trial") || (s.status === "trialing" && s.trial_end && Date.parse(s.trial_end) > now));
  const hasActivePlan = Boolean(current);
  const trialUsed = subscriptions?.some(s => s.stripe_price_id === "sandbox_free_trial") ?? false;
  const validPeriod = current?.current_period_start && current?.current_period_end && Date.parse(current.current_period_start) <= now && Date.parse(current.current_period_end) > now;
  const used = current && validPeriod ? usage?.find(u => u.subscription_id === current.stripe_subscription_id && Date.parse(u.period_start) === Date.parse(current.current_period_start))?.units_used ?? 0 : null;
  const allowance = current?.stripe_price_id === "sandbox_free_trial" ? 200 : current?.status === "trialing" ? 500 : ["price_1UgAJMBuFp984TxnNQJI9Jn7", "price_1UjOQXBuFp984Txnyd7RKGKZ", "price_1UqARdBuFp984Txnise3AvdP", "price_1UqARrBuFp984TxngLWVBMMl"].includes(current?.stripe_price_id ?? "") ? 1000 : 3000;
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content plans-page">
      <header className="plans-hero"><div><p className="plans-kicker plans-fit-label"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 19V9m8 10V5m8 14v-7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/><circle cx="4" cy="6" r="2" fill="currentColor"/><circle cx="12" cy="2.5" r="2" fill="currentColor"/><circle cx="20" cy="9" r="2" fill="currentColor"/></svg> FIND YOUR FIT</p><h1>Big ideas deserve<br /><span>room to grow.</span></h1><p>Start with 30 days free. Then choose the plan that fits the way you work.</p><a href="#paid-plans" className="plans-hero-link">Explore the plans <span aria-hidden="true">↗</span></a></div><div className="plans-hero-art" aria-hidden="true"><svg className="plans-growth-icon" viewBox="0 0 128 128" fill="none"><rect x="22" y="72" width="19" height="34" rx="8" fill="white" fillOpacity=".72"/><rect x="54" y="54" width="19" height="52" rx="8" fill="white" fillOpacity=".85"/><rect x="86" y="31" width="19" height="75" rx="8" fill="white"/><path d="M24 50c23-1 48-13 68-32M80 17l13 1-1 13" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/></svg><small>CREATE · CONNECT · GROW</small></div></header>
      <p className="plans-sandbox"><strong>Sandbox preview</strong> · Use a test card. No real charges.</p>
      {!sandboxCheckoutReady && <p className="workspace-notice">Test checkout is being prepared.</p>}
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
        {subscriptionError ? <p>Subscription tracking is not configured yet.</p> : subscriptions?.length ? subscriptions.map((subscription, index) => <p key={index}>{subscription.stripe_price_id === "sandbox_free_trial" ? "30-day Free" : ["price_1UgAJMBuFp984TxnNQJI9Jn7","price_1UqARdBuFp984Txnise3AvdP"].includes(subscription.stripe_price_id) ? "Pro" : ["price_1UjOQXBuFp984Txnyd7RKGKZ","price_1UqARrBuFp984TxngLWVBMMl"].includes(subscription.stripe_price_id) ? "Hotel" : "Premium"} · {subscription.stripe_price_id === "sandbox_free_trial" && subscription.trial_end && Date.parse(subscription.trial_end) <= now ? "ended" : subscription.status}</p>) : <p>No test subscription recorded yet.</p>}
      </section>
      <section id="ai-credits" className="workspace-create-card"><h2>AI test credits</h2>
        {usageError || subscriptionError ? <p>Usage information is not available yet.</p> : !current ? <p>{trialUsed ? "Your free trial has ended. Choose Pro or Premium to continue with a new monthly allowance." : "Start a test subscription to see an allowance."}</p> : !validPeriod ? <p>Waiting for Stripe to confirm the current billing period.</p> : <><p><strong>{used} / {allowance} credits used</strong></p><p>Each successful AI answer in an agent test or website chat uses one credit. {current.stripe_price_id === "sandbox_free_trial" ? "If you use all 200 credits, AI replies pause for the rest of the trial. Choose a paid plan after the trial ends to continue." : "If you use all your credits, AI replies pause until the next billing period."}</p></>}
        {current && !validPeriod && <form action={syncTestSubscription}><button className="workspace-action" type="submit">Refresh test subscription</button></form>}
      </section>
      {hasActivePlan && <p><Link className="workspace-action" href="/workspace">Continue to your workspaces →</Link></p>}
      <div className="plans-section-heading" id="paid-plans"><div><p className="plans-kicker">YOUR NEXT CHAPTER</p><h2>Made for the way you work.</h2><p>Start with the trial, then choose a monthly plan.</p></div><span>Simple monthly plans</span></div>
      <p className="plans-explainer">An AI agent is an assistant you configure for a role, such as support, bookings or sales. One credit covers one successful AI answer in an agent test or website chat; a conversation may use several credits.</p>
      <div className="plans-grid">
        <section className="plan-card plan-trial" aria-labelledby="free-trial-title"><span className="plan-badge">GET STARTED</span><h3 id="free-trial-title">30-day Free</h3><p className="plan-intro">Explore your ideas before choosing a plan.</p><p className="plan-price">€0 <small>/ 30 days</small></p><ul><li>2 workspaces</li><li>5 team members</li><li>3 AI agents</li><li>200 AI credits during the trial</li></ul><form action={startFreeTrial}><button className="plan-button" disabled={hasActivePlan || trialUsed}>Start free trial <span aria-hidden="true">↗</span></button></form><p className="plan-footnote">A test card is required. No paid plan starts automatically.</p>{trialUsed && !hasActivePlan && <p className="plan-footnote">This account has already used its free trial.</p>}</section>
        <section className="plan-card plan-pro"><span className="plan-badge">FOR CREATORS</span><h3>Pro</h3><p className="plan-intro">Build assistants to help with everyday customer questions.</p><p className="plan-price">€30 <small>/ month</small></p><ul><li>7 workspaces</li><li>2 team members, including the owner</li><li>3 AI agents <small className="plan-detail">For example: support, bookings and sales</small></li><li>1,000 AI credits per month <small className="plan-detail">Up to 1,000 successful AI answers</small></li></ul><form action={checkout}><input type="hidden" name="plan" value="pro" /><button className="plan-button" disabled={hasActivePlan || !sandboxCheckoutReady}>Get started with Pro <span aria-hidden="true">↗</span></button></form></section>
        <section className="plan-card plan-premium"><span className="plan-badge">MORE CAPACITY</span><h3>Premium</h3><p className="plan-intro">Grow your team and build more assistants for your business.</p><p className="plan-price">€49.99 <small>/ month</small></p><ul><li>15 workspaces</li><li>4 team members, including the owner</li><li>5 AI agents <small className="plan-detail">Create assistants for different roles</small></li><li>3,000 AI credits per month <small className="plan-detail">Up to 3,000 successful AI answers</small></li></ul><form action={checkout}><input type="hidden" name="plan" value="premier" /><button className="plan-button" disabled={hasActivePlan || !sandboxCheckoutReady}>Get started with Premium <span aria-hidden="true">↗</span></button></form></section>
        <section className="plan-card plan-hotel"><span className="plan-badge">FOR HOSPITALITY</span><h3>Hotel</h3><p className="plan-intro">A workspace for your hotel team and AI assistants.</p><p className="plan-price">€79.99 <small>/ month</small></p><ul><li>3 hotel workspaces</li><li>32 team members, including the owner</li><li>3 AI agents <small className="plan-detail">For example: guest support and reception</small></li><li>1,000 AI credits per month <small className="plan-detail">Up to 1,000 successful AI answers</small></li></ul><form action={checkout}><input type="hidden" name="plan" value="hotel" /><button className="plan-button" disabled={hasActivePlan || !sandboxCheckoutReady}>Get started with Hotel <span aria-hidden="true">↗</span></button></form><p className="plan-footnote">Hotel tools and integrations are still being built.</p></section>
      </div>
      {hasActivePlan && <p className="plans-availability">Your account already has an active test trial or plan. Plan selection is unavailable while it is active.</p>}
      <Link className="workspace-back" href="/workspace">← Back to workspaces</Link>
    </section>
  </main>;
}


