// Production billing is unavailable unless every setting is explicitly configured.
// This module does not create Stripe sessions or make network requests.
export const LIVE_PLAN_AMOUNTS = Object.freeze({ pro: 3000, premium: 4999, hotel: 7999 });
const productionDatabase = 'https://pwyvmcjmzfynfcdplmqx.supabase.co';
const productionOrigin = 'https://yokubo-tau.vercel.app';

export function getLiveBillingConfig(env) {
  if (env.VERCEL_ENV !== 'production' || env.YOKUBO_LIVE_BILLING_ENABLED !== 'true' ||
      env.NEXT_PUBLIC_SUPABASE_URL !== productionDatabase || env.YOKUBO_PUBLIC_ORIGIN !== productionOrigin ||
      !/^(sk|rk)_live_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY || '')) return null;

  const prices = { pro: env.STRIPE_LIVE_PRICE_PRO, premium: env.STRIPE_LIVE_PRICE_PREMIUM, hotel: env.STRIPE_LIVE_PRICE_HOTEL };
  if (Object.values(prices).some(id => !/^price_[A-Za-z0-9]+$/.test(id || '')) || new Set(Object.values(prices)).size !== 3) return null;
  return { origin: productionOrigin, prices };
}

export function isExpectedLivePrice(price, plan, config, { requireActive = true } = {}) {
  if (!Object.hasOwn(LIVE_PLAN_AMOUNTS, plan) || !config?.prices) return false;
  return Boolean(price && price.id === config.prices[plan] && price.livemode === true && (!requireActive || price.active === true) &&
    price.currency === 'eur' && price.unit_amount === LIVE_PLAN_AMOUNTS[plan] && price.tax_behavior === 'inclusive' && price.type === 'recurring' &&
    price.recurring?.interval === 'month' && price.recurring?.interval_count === 1);
}

// Validate a subscription retrieved from Stripe, not an unverified webhook body.
// This only prepares a record; it does not grant access or modify the database.
export function normalizeLiveSubscription(subscription, config) {
  return normalizeSubscription(subscription, config, isExpectedLivePrice, true);
}

export function normalizeSubscription(subscription, config, expectedPrice, liveMode) {
  const statuses = new Set(['incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused']);
  const userId = subscription?.metadata?.supabase_user_id;
  const customer = typeof subscription?.customer === 'string' ? subscription.customer : subscription?.customer?.id;
  const items = subscription?.items?.data;
  if (subscription?.livemode !== liveMode || !/^sub_[A-Za-z0-9]+$/.test(subscription.id || '') ||
      !/^cus_[A-Za-z0-9]+$/.test(customer || '') || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId || '') ||
      !statuses.has(subscription.status) || !Array.isArray(items) || items.length !== 1) return null;
  const item = items[0];
  // Archived prices remain valid for existing subscribers, including cancellations.
  const plan = Object.keys(LIVE_PLAN_AMOUNTS).find(name => expectedPrice(item?.price, name, config, { requireActive: false }));
  if (!plan || !Number.isSafeInteger(item.current_period_start) || !Number.isSafeInteger(item.current_period_end) ||
      item.current_period_start < 1 || item.current_period_end <= item.current_period_start ||
      item.current_period_end > 253402300799 || (subscription.trial_end != null && (!Number.isSafeInteger(subscription.trial_end) || subscription.trial_end < 1 || subscription.trial_end > 253402300799))) return null;
  return {
    stripe_subscription_id: subscription.id, user_id: userId, stripe_customer_id: customer,
    stripe_price_id: item.price.id, status: subscription.status,
    trial_end: subscription.trial_end == null ? null : new Date(subscription.trial_end * 1000).toISOString(),
    current_period_start: new Date(item.current_period_start * 1000).toISOString(),
    current_period_end: new Date(item.current_period_end * 1000).toISOString(),
    cancel_at_period_end: subscription.cancel_at_period_end === true,
  };
}
