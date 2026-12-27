import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareLiveCheckout, beginReservedCheckout, recoverExpiredCheckout, recoverCompletedCheckout, recoverUncertainCheckout } from './production-draft/stripe-checkout.mjs';

const env = { VERCEL_ENV:'production', YOKUBO_LIVE_BILLING_ENABLED:'true', NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co', YOKUBO_PUBLIC_ORIGIN:'https://yokubo-tau.vercel.app', STRIPE_SECRET_KEY:'sk_live_sample', STRIPE_LIVE_PRICE_PRO:'price_1UptMPI663ycMe12miTU3gXa', STRIPE_LIVE_PRICE_PREMIUM:'price_1UptQ3I663ycMe12FqRYCt1v', STRIPE_LIVE_PRICE_HOTEL:'price_1UptQnI663ycMe12fNaD3MtS' };
const input = { env, plan:'pro', user:{id:'00000000-0000-0000-0000-000000000001', email:'sample@example.test'}, origin:'https://yokubo-tau.vercel.app', price:{id:env.STRIPE_LIVE_PRICE_PRO, livemode:true, active:true, currency:'eur', unit_amount:3000, tax_behavior:'inclusive', type:'recurring', recurring:{interval:'month', interval_count:1}}, subscriptions:[] };

test('checkout preparation binds the selected price and account to the verified origin', () => {
  const result = prepareLiveCheckout(input);
  assert.equal(result.line_items[0].price, env.STRIPE_LIVE_PRICE_PRO);
  assert.equal(result.subscription_data.metadata.supabase_user_id, input.user.id);
  assert.equal(result.success_url, 'https://yokubo-tau.vercel.app/plans?checkout=success');
});

test('automatic tax requires an explicit production activation', () => {
  assert.equal(prepareLiveCheckout(input).automatic_tax, undefined);
  assert.equal(prepareLiveCheckout({...input, env:{...env,YOKUBO_STRIPE_TAX_ENABLED:'false'}}).automatic_tax, undefined);
  assert.deepEqual(prepareLiveCheckout({...input, env:{...env,YOKUBO_STRIPE_TAX_ENABLED:'true'}}).automatic_tax, {enabled:true});
});

test('only the identified sandbox trial is ignored by live checkout', () => {
  const sandboxTrial={status:'trialing',stripe_price_id:'price_1UgAJMBuFp984TxnNQJI9Jn7'};
  assert.ok(prepareLiveCheckout({...input,subscriptions:[sandboxTrial]}));
  assert.equal(prepareLiveCheckout({...input,subscriptions:[sandboxTrial,{status:'active',stripe_price_id:'price_unknown'}]}),null);
  assert.equal(prepareLiveCheckout({...input,subscriptions:[{status:'trialing',stripe_price_id:null}]}),null);
});

test('checkout creation requires a reservation and keeps ambiguous outcomes blocked', async () => {
  let creates=0, claimed=false;
  const claim=async()=> claimed ? null : (claimed=true,'00000000-0000-0000-0000-000000000123');
  const create=async (_params, options)=>{creates++; assert.equal(options.idempotencyKey,'live-checkout-00000000-0000-0000-0000-000000000123'); throw new Error('ambiguous timeout');};
  assert.equal((await beginReservedCheckout({...input,claim,create})).state,'reconciliation_required');
  assert.equal((await beginReservedCheckout({...input,claim,create})).state,'blocked');
  assert.equal(creates,1);
});

test('only a verified expired unpaid session can release a reservation', async () => {
  const session={id:'cs_live_sample',livemode:true,mode:'subscription',status:'expired',payment_status:'unpaid',subscription:null,client_reference_id:input.user.id,metadata:{reservation_token:'00000000-0000-0000-0000-000000000123'}};
  let releases=0;
  const release=async()=>{releases++;return true;};
  for (const change of [{livemode:false},{status:'complete'},{status:'open'},{payment_status:'paid'},{subscription:'sub_sample'},{id:'cs_test_sample'}]) assert.equal(await recoverExpiredCheckout({env,session:{...session,...change},release}),false);
  assert.equal(releases,0);
  assert.equal(await recoverExpiredCheckout({env,session,release}),true);
  assert.equal(releases,1);
});

test('completed checkout is released only for the matching terminal subscription', async () => {
  const session={id:'cs_live_sample',livemode:true,mode:'subscription',status:'complete',subscription:'sub_sample',client_reference_id:input.user.id,metadata:{reservation_token:'00000000-0000-0000-0000-000000000123'}};
  let releases=0;
  const release=async()=>{releases++;return true;};
  const subscriptions=[{stripe_subscription_id:'sub_sample',status:'canceled'}];
  for (const change of [{livemode:false},{status:'open'},{subscription:'sub_other'},{client_reference_id:'bad'},{id:'cs_test_sample'}]) assert.equal(await recoverCompletedCheckout({env,session:{...session,...change},subscriptions,release}),false);
  for (const status of ['active','trialing','past_due','incomplete','unpaid']) assert.equal(await recoverCompletedCheckout({env,session,subscriptions:[{stripe_subscription_id:'sub_sample',status}],release}),false);
  assert.equal(releases,0);
  assert.equal(await recoverCompletedCheckout({env,session,subscriptions,release}),true);
  assert.equal(releases,1);
});

test('uncertain checkout retries use the original payload and key only within the safe window', async () => {
  const token='00000000-0000-0000-0000-000000000123', now=Date.now();
  const params=prepareLiveCheckout(input);
  const reservation={user_id:input.user.id,token,session_id:null,created_at:new Date(now-60000).toISOString(),request_payload:params};
  let calls=0;
  const create=async(payload,options)=>{calls++;assert.deepEqual(payload,{...params,metadata:{reservation_token:token}});assert.equal(options.idempotencyKey,`live-checkout-${token}`);return {id:'cs_live_sample',livemode:true,client_reference_id:input.user.id,metadata:{reservation_token:token}};};
  const attach=async(user,t,id)=>user===input.user.id && t===token && id==='cs_live_sample';
  assert.equal((await recoverUncertainCheckout({env,reservation,now,create,attach})).state,'recovered');
  for (const change of [{created_at:new Date(now-22*3600000).toISOString()},{created_at:new Date(now+10000).toISOString()},{session_id:'cs_live_existing'},{user_id:'invalid'}]) assert.equal((await recoverUncertainCheckout({env,reservation:{...reservation,...change},now,create,attach})).state,'review_required');
  assert.equal(calls,1);
});

test('checkout preparation fails closed for invalid configurations and unresolved subscriptions', () => {
  for (const change of [{origin:'https://other.example'}, {user:{id:'invalid',email:'sample@example.test'}}, {subscriptions:null}, {subscriptions:[{status:'past_due'}]}, {price:{...input.price,livemode:false}}, {price:{...input.price,tax_behavior:'exclusive'}}, {env:{...env,YOKUBO_LIVE_BILLING_ENABLED:'false'}}]) {
    assert.equal(prepareLiveCheckout({...input,...change}), null);
  }
});
