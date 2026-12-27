import { getLiveBillingConfig, normalizeLiveSubscription, normalizeSubscription } from './stripe-live-config.mjs';
import { getSandboxBillingConfig, isExpectedSandboxPrice } from './stripe-sandbox-config.mjs';

// Draft adapter. Claim must acquire the database lease before Stripe is read;
// finish must atomically verify that lease and ownership while saving the record.
export async function processLiveStripeEvent({ env, body, signature, verify, claim, retrieve, finish }) {
  const config = getLiveBillingConfig(env);
  return processEvent({env,body,signature,verify,claim,retrieve,finish,config,liveMode:true,normalize:normalizeLiveSubscription});
}

export async function processSandboxStripeEvent({ env, body, signature, verify, claim, retrieve, finish }) {
  const config = getSandboxBillingConfig(env);
  return processEvent({env,body,signature,verify,claim,retrieve,finish,config,liveMode:false,normalize:(subscription,cfg)=>normalizeSubscription(subscription,cfg,isExpectedSandboxPrice,false)});
}

async function processEvent({ env, body, signature, verify, claim, retrieve, finish, config, liveMode, normalize }) {
  if (!config || !env.STRIPE_WEBHOOK_SECRET || typeof signature !== 'string' || !signature) return { status: 400 };
  let event;
  try { event = await verify(body, signature, env.STRIPE_WEBHOOK_SECRET); }
  catch { return { status: 400 }; }
  if (event?.livemode !== liveMode) return { status: 400 };
  const subscriptionEvents = ['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'];
  const paymentEvents = ['invoice.paid', 'invoice.payment_failed', 'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed'];
  if (!subscriptionEvents.includes(event.type) && !(liveMode && paymentEvents.includes(event.type))) return { status: 200 };
  const object = event.data?.object;
  const reference = subscriptionEvents.includes(event.type) ? object?.id : event.type.startsWith('invoice.') ? (object?.parent?.subscription_details?.subscription ?? object?.subscription) : object?.subscription;
  const id = typeof reference === 'string' ? reference : reference?.id;
  if (!id && paymentEvents.includes(event.type)) return { status: 200 }; // Unrelated one-time payment or invoice.
  if (!/^sub_[A-Za-z0-9]+$/.test(id || '')) return { status: 400 };
  try {
    const lease = await claim(id);
    if (!lease) return { status: 503 };
    const subscription = await retrieve(id);
    if (subscription?.id !== id) return { status: 400 };
    const record = normalize(subscription, config);
    if (!record) return { status: 400 };
    if (liveMode && record.status === 'active') {
      // An active subscription can still have an asynchronous first payment in
      // flight. Only an expanded, matching, paid invoice grants paid access.
      const invoice = subscription.latest_invoice;
      const invoiceSubscription = invoice?.parent?.subscription_details?.subscription ?? invoice?.subscription;
      const invoiceSubscriptionId = typeof invoiceSubscription === 'string' ? invoiceSubscription : invoiceSubscription?.id;
      const invoiceCustomer = typeof invoice?.customer === 'string' ? invoice.customer : invoice?.customer?.id;
      if (!invoice || typeof invoice !== 'object' || invoice.livemode !== true || invoiceSubscriptionId !== id || invoiceCustomer !== record.stripe_customer_id || !['draft','open','paid','uncollectible','void'].includes(invoice.status)) return { status: 503 };
      if (invoice.status !== 'paid' || invoice.paid === false) record.status = 'incomplete';
    }
    if (!await finish(id, lease, record)) return { status: 503 };
    return { status: 200 };
  } catch { return { status: 500 }; }
}
