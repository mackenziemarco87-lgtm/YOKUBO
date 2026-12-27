import { getLiveBillingConfig, normalizeLiveSubscription } from './stripe-live-config.mjs';

// Node/Vercel adapter. Dependencies are injected to allow signed-event tests.
export async function handleStandaloneLiveWebhook(req,res,{env,makeStripe,makeDb}) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST') return res.status(405).end();
  const config=getLiveBillingConfig(env);
  if(!config || !env.STRIPE_WEBHOOK_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY) return res.status(503).end('Webhook not configured');
  let raw;
  try {
    let size=0; const chunks=[];
    for await(const chunk of req) { size+=chunk.length; if(size>65536)return res.status(413).end(); chunks.push(chunk); }
    raw=Buffer.concat(chunks);
  } catch {return res.status(400).end();}
  const signature=req.headers['stripe-signature'];
  if(typeof signature!=='string' || !signature) return res.status(400).end();
  let stripe,event;
  try {stripe=makeStripe(env.STRIPE_SECRET_KEY);event=stripe.webhooks.constructEvent(raw,signature,env.STRIPE_WEBHOOK_SECRET);} catch {return res.status(400).end();}
  if(event?.livemode!==true) return res.status(400).end();
  const subscriptionEvents=['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'];
  const paymentEvents=['invoice.paid','invoice.payment_failed','checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed'];
  if(!subscriptionEvents.includes(event.type) && !paymentEvents.includes(event.type))return res.status(200).end('Received');
  const object=event.data?.object;
  const reference=subscriptionEvents.includes(event.type)?object?.id:event.type.startsWith('invoice.')?(object?.parent?.subscription_details?.subscription??object?.subscription):object?.subscription;
  const id=typeof reference==='string'?reference:reference?.id;
  if(!id && paymentEvents.includes(event.type))return res.status(200).end('Received');
  if(!/^sub_[A-Za-z0-9]+$/.test(id||'')) return res.status(400).end();
  try {
    const db=makeDb(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY);
    const claim=await db.rpc('claim_live_stripe_reconciliation',{p_subscription_id:id});
    if(claim.error || typeof claim.data!=='string') return res.status(503).end();
    const subscription=await stripe.subscriptions.retrieve(id,{expand:['latest_invoice']});
    if(subscription?.id!==id) return res.status(400).end();
    const record=normalizeLiveSubscription(subscription,config);
    if(!record) return res.status(400).end();
    if(record.status==='active') {
      const invoice=subscription.latest_invoice;
      const ref=invoice?.parent?.subscription_details?.subscription??invoice?.subscription;
      const invoiceSubscription=typeof ref==='string'?ref:ref?.id;
      const customer=typeof invoice?.customer==='string'?invoice.customer:invoice?.customer?.id;
      if(!invoice || typeof invoice!=='object' || invoice.livemode!==true || invoiceSubscription!==id || customer!==record.stripe_customer_id || typeof invoice.paid!=='boolean')return res.status(503).end();
      if(invoice.paid!==true || invoice.status!=='paid')record.status='incomplete';
    }
    const finish=await db.rpc('finish_live_stripe_reconciliation',{p_subscription_id:id,p_token:claim.data,p_user_id:record.user_id,p_customer_id:record.stripe_customer_id,p_price_id:record.stripe_price_id,p_status:record.status,p_trial_end:record.trial_end,p_period_start:record.current_period_start,p_period_end:record.current_period_end,p_cancel:record.cancel_at_period_end});
    return res.status(finish.error || finish.data!==true ? 503:200).end(finish.error || finish.data!==true ? undefined:'Received');
  } catch {return res.status(503).end();}
}
