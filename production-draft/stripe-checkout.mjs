import { getLiveBillingConfig, isExpectedLivePrice } from './stripe-live-config.mjs';
import { getSandboxBillingConfig, isExpectedSandboxPrice } from './stripe-sandbox-config.mjs';

// Draft preparation only: the caller must separately ensure one checkout per
// account and implement verified webhook processing before enabling billing.
export function prepareLiveCheckout({ env, plan, user, origin, price, subscriptions }) {
  const config = getLiveBillingConfig(env);
  return prepareCheckout({plan,user,origin,price,subscriptions},config,isExpectedLivePrice);
}

export function prepareSandboxCheckout({ env, plan, user, origin, price, subscriptions }) {
  return prepareCheckout({plan,user,origin,price,subscriptions},getSandboxBillingConfig(env),isExpectedSandboxPrice);
}

function prepareCheckout({plan,user,origin,price,subscriptions},config,expectedPrice) {
  if (!config || origin !== config.origin || !expectedPrice(price, plan, config)) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user?.id || '') ||
      typeof user?.email !== 'string' || !user.email.includes('@') || !Array.isArray(subscriptions)) return null;
  // An existing unresolved subscription requires reconciliation, not another checkout.
  if (subscriptions.some(s => ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'].includes(s.status))) return null;
  return {
    mode: 'subscription', payment_method_collection: 'always', customer_email: user.email,
    client_reference_id: user.id, line_items: [{ price: price.id, quantity: 1 }],
    subscription_data: { metadata: { supabase_user_id: user.id } },
    success_url: `${config.origin}/plans?checkout=success`, cancel_url: `${config.origin}/plans?checkout=cancelled`,
  };
}

// Draft orchestration. A failed or ambiguous Stripe call must retain the
// reservation until an independently verified reconciliation resolves it.
export async function beginReservedCheckout({ claim, create, attach, ...input }) {
  return beginCheckout({claim,create,attach,input,params:prepareLiveCheckout(input),liveMode:true});
}

export async function beginSandboxCheckout({ claim, create, attach, ...input }) {
  return beginCheckout({claim,create,attach,input,params:prepareSandboxCheckout(input),liveMode:false});
}

async function beginCheckout({claim,create,attach,input,params,liveMode}) {
  if (!params) return { state: 'invalid' };
  const token = await claim(input.user.id,params);
  if (!token) return { state: 'blocked' };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) throw new Error('Invalid reservation');
  try {
    const session = await create({ ...params, metadata: { reservation_token: token } }, { idempotencyKey: `${liveMode ? 'live' : 'sandbox'}-checkout-${token}` });
    const idPattern = liveMode ? /^cs_live_[A-Za-z0-9]+$/ : /^cs_test_[A-Za-z0-9]+$/;
    if (!session?.url || session.livemode !== liveMode || session.client_reference_id !== input.user.id || session.metadata?.reservation_token !== token || !idPattern.test(session.id || '') || !await attach(input.user.id,token,session.id)) return { state: 'reconciliation_required' };
    return { state: 'created', url: session.url };
  } catch { return { state: 'reconciliation_required' }; }
}

// Replay exactly the stored request with the original idempotency key only
// within a conservative window, measured from the DB reservation timestamp.
export async function recoverUncertainCheckout({ env, reservation, now = Date.now(), create, attach }) {
  if (!getLiveBillingConfig(env) || !reservation || reservation.session_id != null || !Number.isFinite(now)) return { state:'review_required' };
  const created = Date.parse(reservation.created_at);
  const user = reservation.user_id, token = reservation.token, params = reservation.request_payload;
  const validUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || '');
  if (!Number.isFinite(created) || created > now || now-created >= 22*60*60*1000 || !validUuid(user) || !validUuid(token) || !params || typeof params !== 'object' || Array.isArray(params) || params.client_reference_id !== user || params.mode !== 'subscription' || params.metadata != null) return { state:'review_required' };
  try {
    const session = await create({ ...params, metadata: { reservation_token: token } }, { idempotencyKey: `live-checkout-${token}` });
    if (!/^cs_live_[A-Za-z0-9]+$/.test(session?.id || '') || session.livemode !== true || session.client_reference_id !== user || session.metadata?.reservation_token !== token || !await attach(user,token,session.id)) return { state:'review_required' };
    return { state:'recovered', session_id:session.id };
  } catch { return { state:'review_required' }; }
}

// Retrieve the session directly from Stripe before calling this function.
export async function recoverExpiredCheckout({ env, session, release }) {
  if (!getLiveBillingConfig(env) || session?.livemode !== true || session.mode !== 'subscription' || session.status !== 'expired' || session.payment_status !== 'unpaid' || session.subscription != null || !/^cs_live_[A-Za-z0-9]+$/.test(session.id || '') || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session.client_reference_id || '') || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session.metadata?.reservation_token || '')) return false;
  return (await release(session.client_reference_id, session.metadata.reservation_token, session.id)) === true;
}

// Release only a verified, terminal sandbox reservation; unknown outcomes remain blocked.
export async function recoverSandboxCheckout({env, userId, reservation, session, records, retrieveSubscription, release}) {
  const uuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || '');
  if (!getSandboxBillingConfig(env) || !uuid(userId) || !uuid(reservation?.token) ||
      !/^cs_test_[A-Za-z0-9]+$/.test(reservation?.session_id || '') || session?.id !== reservation.session_id ||
      session.livemode !== false || session.mode !== 'subscription' || session.client_reference_id !== userId ||
      session.metadata?.reservation_token !== reservation.token || !Array.isArray(records)) return false;
  if (session.status === 'expired' && session.payment_status === 'unpaid' && session.subscription == null) {
    return (await release(userId, reservation.token, session.id)) === true;
  }
  if (session.status !== 'complete' || !['paid','no_payment_required'].includes(session.payment_status) ||
      typeof session.subscription !== 'string' || !/^sub_[A-Za-z0-9]+$/.test(session.subscription)) return false;
  const record = records.find(r => r.stripe_subscription_id === session.subscription);
  if (!record || !['canceled','incomplete_expired'].includes(record.status)) return false;
  const subscription = await retrieveSubscription(session.subscription);
  if (subscription?.id !== session.subscription || subscription.livemode !== false ||
      subscription.metadata?.supabase_user_id !== userId || subscription.status !== record.status ||
      typeof session.customer !== 'string' || subscription.customer !== session.customer) return false;
  return (await release(userId, reservation.token, session.id)) === true;
}

// Replay an uncertain sandbox request only while Stripe's idempotency key is reliable.
export async function recoverUncertainSandboxCheckout({ env, reservation, now = Date.now(), create, attach }) {
  const validUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || '');
  if (!getSandboxBillingConfig(env) || !reservation || reservation.session_id != null || !Number.isFinite(now)) return { state:'review_required' };
  const created = Date.parse(reservation.created_at);
  const user = reservation.user_id, token = reservation.token, params = reservation.request_payload;
  if (!Number.isFinite(created) || created > now || now-created >= 22*60*60*1000 || !validUuid(user) || !validUuid(token) || !params || typeof params !== 'object' || Array.isArray(params) || params.client_reference_id !== user || params.mode !== 'subscription' || params.metadata != null) return { state:'review_required' };
  try {
    const session = await create({ ...params, metadata: { reservation_token: token } }, { idempotencyKey: `sandbox-checkout-${token}` });
    if (!/^cs_test_[A-Za-z0-9]+$/.test(session?.id || '') || session.livemode !== false || session.client_reference_id !== user || session.metadata?.reservation_token !== token || !await attach(user,token,session.id)) return { state:'review_required' };
    return { state:'recovered', session_id:session.id };
  } catch { return { state:'review_required' }; }
}
