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
  if (!['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'].includes(event.type)) return { status: 200 };
  const id = event.data?.object?.id;
  if (!/^sub_[A-Za-z0-9]+$/.test(id || '')) return { status: 400 };
  try {
    const lease = await claim(id);
    if (!lease) return { status: 503 };
    const subscription = await retrieve(id);
    if (subscription?.id !== id) return { status: 400 };
    const record = normalize(subscription, config);
    if (!record) return { status: 400 };
    if (!await finish(id, lease, record)) return { status: 503 };
    return { status: 200 };
  } catch { return { status: 500 }; }
}
