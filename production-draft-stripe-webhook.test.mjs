import test from 'node:test';
import assert from 'node:assert/strict';
import { processLiveStripeEvent } from './production-draft/stripe-webhook.mjs';

const env = { VERCEL_ENV:'production', YOKUBO_LIVE_BILLING_ENABLED:'true', NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co', YOKUBO_PUBLIC_ORIGIN:'https://yokubo-tau.vercel.app', STRIPE_SECRET_KEY:'sk_live_sample', STRIPE_WEBHOOK_SECRET:'whsec_sample', STRIPE_LIVE_PRICE_PRO:'price_1UptMPI663ycMe12miTU3gXa', STRIPE_LIVE_PRICE_PREMIUM:'price_1UptQ3I663ycMe12FqRYCt1v', STRIPE_LIVE_PRICE_HOTEL:'price_1UptQnI663ycMe12fNaD3MtS' };
const subscription = { id:'sub_example', customer:'cus_example', livemode:true, status:'active', latest_invoice:{livemode:true,customer:'cus_example',parent:{subscription_details:{subscription:'sub_example'}},status:'paid',paid:true}, metadata:{supabase_user_id:'00000000-0000-0000-0000-000000000001'}, items:{data:[{price:{id:env.STRIPE_LIVE_PRICE_PRO,livemode:true,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}},current_period_start:1800000000,current_period_end:1802592000}]},trial_end:null };
const event = {livemode:true,type:'customer.subscription.updated',data:{object:{id:'sub_example'}}};

test('live subscription events verify their signature and retrieve current Stripe state before recording', async () => {
  let saved;
  const result = await processLiveStripeEvent({env,body:'payload',signature:'signed',verify:async (body,sig,secret) => { assert.equal(sig,'signed'); assert.equal(secret,'whsec_sample'); return event; },claim:async()=> 'lease',retrieve:async id => {assert.equal(id,'sub_example'); return subscription;},finish:async (id,lease,record) => {assert.equal(lease,'lease'); saved=record; return true;} });
  assert.equal(result.status,200);
  assert.equal(saved.stripe_price_id,env.STRIPE_LIVE_PRICE_PRO);
  assert.equal(saved.user_id,subscription.metadata.supabase_user_id);
});

test('active access requires matching paid invoice and invoice events reconcile current state', async () => {
  let saved;
  const base={env,body:'payload',signature:'signed',verify:async()=>event,claim:async()=> 'lease',retrieve:async()=>subscription,finish:async (_id,_lease,record)=>{saved=record;return true;}};
  assert.equal((await processLiveStripeEvent({...base,retrieve:async()=>({...subscription,latest_invoice:{...subscription.latest_invoice,status:'open',paid:false}})})).status,200);
  assert.equal(saved.status,'incomplete');
  const { paid: _legacyPaid, ...currentInvoice } = subscription.latest_invoice;
  assert.equal((await processLiveStripeEvent({...base,retrieve:async()=>({...subscription,latest_invoice:currentInvoice})})).status,200);
  assert.equal(saved.status,'active');
  assert.equal((await processLiveStripeEvent({...base,retrieve:async()=>({...subscription,latest_invoice:{...currentInvoice,status:'unknown'}})})).status,503);
  assert.equal((await processLiveStripeEvent({...base,retrieve:async()=>({...subscription,latest_invoice:{...currentInvoice,status:'open'}})})).status,200);
  assert.equal(saved.status,'incomplete');
  assert.equal((await processLiveStripeEvent({...base,retrieve:async()=>({...subscription,latest_invoice:'in_unexpanded'})})).status,503);
  assert.equal((await processLiveStripeEvent({...base,retrieve:async()=>({...subscription,latest_invoice:{...subscription.latest_invoice,customer:'cus_other'}})})).status,503);
  const invoiceEvent={livemode:true,type:'invoice.paid',data:{object:{parent:{subscription_details:{subscription:'sub_example'}}}}};
  assert.equal((await processLiveStripeEvent({...base,verify:async()=>invoiceEvent})).status,200);
  assert.equal(saved.status,'active');
  const checkoutEvent={livemode:true,type:'checkout.session.async_payment_succeeded',data:{object:{subscription:'sub_example'}}};
  assert.equal((await processLiveStripeEvent({...base,verify:async()=>checkoutEvent})).status,200);
  assert.equal((await processLiveStripeEvent({...base,verify:async()=>({...checkoutEvent,data:{object:{subscription:null}}})})).status,200);
});

test('invalid signatures, test events and incorrect subscriptions never write', async () => {
  const base = {env,body:'payload',signature:'signed',verify:async()=>event,claim:async()=> 'lease',retrieve:async()=>subscription,finish:async()=>{throw new Error('unexpected write');}};
  for (const [changes,status] of [[{signature:''},400],[{verify:async()=>{throw new Error();}},400],[{verify:async()=>({...event,livemode:false})},400],[{retrieve:async()=>({...subscription,livemode:false})},400],[{retrieve:async()=>({...subscription,id:'sub_other'})},400]]) {
    assert.equal((await processLiveStripeEvent({...base,...changes})).status,status);
  }
  assert.equal((await processLiveStripeEvent(base)).status,500);
  assert.equal((await processLiveStripeEvent({...base,claim:async()=>null})).status,503);
  assert.equal((await processLiveStripeEvent({...base,finish:async()=>false})).status,503);
});
