import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { startLiveCheckout } from "./actions";
import { isLegacySandboxSubscription } from "@/production-draft/stripe-legacy-subscription.mjs";

type PlanUser = { id: string; email?: string };
type PageState = { error?: string; checkout?: string };

const cards = [
  { key: "pro", name: "Pro", price: "€30", workspaces: "7 workspaces", team: "2 team members, including the owner", agents: "3 AI agents", credits: "1,000 AI credits per month" },
  { key: "premium", name: "Premium", price: "€49.99", workspaces: "15 workspaces", team: "4 team members, including the owner", agents: "5 AI agents", credits: "3,000 AI credits per month" },
  { key: "hotel", name: "Hotel", price: "€79.99", workspaces: "3 hotel workspaces", team: "32 team members, including the owner", agents: "3 AI agents", credits: "1,000 AI credits per month" },
];

export async function LivePlans({ user, state }: { user: PlanUser; state: PageState }) {
  const supabase = await createClient();
  const { data: subscriptions, error } = await supabase.from("billing_subscriptions").select("status,stripe_price_id,current_period_end").eq("user_id",user.id);
  const enabled = process.env.YOKUBO_LIVE_CHECKOUT_ENABLED === "true" && process.env.YOKUBO_LIVE_BILLING_ENABLED === "true";
  const hasUnresolved = subscriptions?.some(s => !isLegacySandboxSubscription(s) && ["active","trialing","past_due","unpaid","incomplete","paused"].includes(s.status)) ?? false;
  const blocked = !enabled || Boolean(error) || hasUnresolved;
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content plans-page">
      <div className="plans-section-heading"><div><p className="plans-kicker">FIND YOUR FIT</p><h1>Choose your YOKUBO plan</h1><p>Monthly subscription prices.</p></div></div>
      {!enabled && <p className="workspace-notice">Online checkout is being prepared.</p>}
      {error && <p className="workspace-error" role="alert">Subscription information is unavailable. Please try again later.</p>}
      {state.checkout === "success" && <p className="workspace-notice" role="status">Checkout completed. Your subscription is being confirmed.</p>}
      {state.checkout === "cancelled" && <p className="workspace-notice" role="status">You returned from checkout. An open session can be resumed by selecting the same plan.</p>}
      {state.error === "checkout_expired" && <p className="workspace-notice" role="status">Your previous checkout has been cleared. Select a plan again to start a new one.</p>}
      {state.error && state.error !== "checkout_expired" && <p className="workspace-error" role="alert">Checkout could not be started. Please try again later or contact support.</p>}
      {hasUnresolved && <p className="workspace-notice">Your account has a subscription that needs to be managed before starting another.</p>}
      <div className="plans-grid">{cards.map(card => <section key={card.key} className={`plan-card plan-${card.key}`}>
        <h2>{card.name}</h2><p className="plan-price">{card.price} <small>/ month</small></p>
        <ul><li>{card.workspaces}</li><li>{card.team}</li><li>{card.agents}</li><li>{card.credits}</li></ul>
        <form action={startLiveCheckout}><input type="hidden" name="plan" value={card.key}/><button className="plan-button" disabled={blocked}>Choose {card.name}</button></form>
      </section>)}</div>
      <Link className="workspace-back" href="/workspace">← Back to workspaces</Link>
    </section>
  </main>;
}
