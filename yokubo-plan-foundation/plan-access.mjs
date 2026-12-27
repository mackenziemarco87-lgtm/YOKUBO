// Sandbox plan rules. These are not connected to production or to a database.
export const PLAN_LIMITS = Object.freeze({
  trial: Object.freeze({ workspaces: 2, teamMembers: 5, agents: 3, credits: 200 }),
  pro: Object.freeze({ workspaces: 7, teamMembers: 10, agents: 3, credits: 1000 }),
  premium: Object.freeze({ workspaces: 15, teamMembers: 15, agents: 5, credits: 3000 }),
});

const PRICE_PLANS = Object.freeze({
  price_1UgAJMBuFp984TxnNQJI9Jn7: "pro",
  price_1UgAMGBuFp984TxniKRD3wxh: "premium",
});
const LEGACY_TRIAL_LIMITS = Object.freeze({ workspaces: 5, teamMembers: 15, agents: 5, credits: 500 });

// Only a verified server-side subscription record may be supplied here.
export function subscriptionEntitlement(subscription, now = new Date()) {
  if (!subscription || (!Object.hasOwn(PRICE_PLANS, subscription.stripe_price_id) && subscription.stripe_price_id !== "sandbox_free_trial")) return null;
  if (subscription.status === "trialing") {
    const end = Date.parse(subscription.trial_end);
    if (!Number.isFinite(end) || end <= now.getTime()) return null;
    return { plan: "trial", selectedPlan: PRICE_PLANS[subscription.stripe_price_id] ?? null, limits: subscription.stripe_price_id === "sandbox_free_trial" ? PLAN_LIMITS.trial : LEGACY_TRIAL_LIMITS };
  }
  if (subscription.status === "active" && Object.hasOwn(PRICE_PLANS, subscription.stripe_price_id)) {
    const plan = PRICE_PLANS[subscription.stripe_price_id];
    return { plan, selectedPlan: plan, limits: PLAN_LIMITS[plan] };
  }
  return null;
}

