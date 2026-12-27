import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {handleStandaloneLiveWebhook} from '../lib/standalone-live-webhook.mjs';

test('standalone live webhook verifies signed events before updating subscriptions',async()=>{
  const env={VERCEL_ENV:'production',YOKUBO_LIVE_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co',YOKUBO_PUBLIC_ORIGIN:'https://yokubo-tau.vercel.app',SUPABASE_SERVICE_ROLE_KEY:'service',STRIPE_SECRET_KEY:'sk_live_sample',STRIPE_WEBHOOK_SECRET:'whsec_sample',STRIPE_LIVE_PRICE_PRO:'price_1UptMPI663ycMe12miTU3gXa',STRIPE_LIVE_PRICE_PREMIUM:'price_1UptQ3I663ycMe12FqRYCt1v',STRIPE_LIVE_PRICE_HOTEL:'price_1UptQnI663ycMe12fNaD3MtS'};
  const now=Math.floor(Date.now()/1000),price={id:env.STRIPE_LIVE_PRICE_PRO,livemode:true,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}};
  const subscription={id:'sub_sample',customer:'cus_sample',livemode:true,status:'active',latest_invoice:{livemode:true,customer:'cus_sample',parent:{subscription_details:{subscription:'sub_sample'}},status:'paid',paid:true},metadata:{supabase_user_id:'00000000-0000-0000-0000-000000000001'},items:{data:[{price,current_period_start:now-60,current_period_end:now+3600}]},trial_end:null,cancel_at_period_end:false};
  const body=JSON.stringify({id:'evt_sample',livemode:true,type:'customer.subscription.updated',data:{object:{id:subscription.id}}});
  const stripe=new Stripe('sk_test_sample'); stripe.subscriptions.retrieve=async()=>subscription;
  const signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:env.STRIPE_WEBHOOK_SECRET});
  const calls=[]; const db={rpc:async(name,args)=>{calls.push({name,args});return name==='claim_live_stripe_reconciliation'?{data:'lease',error:null}:{data:true,error:null};}};
  const invoke=async({payload=body,sig=signature,settings=env,method='POST'}={})=>{let status;const res={setHeader(){},status(n){status=n;return this;},end(){return status;}};const req={method,headers:{'stripe-signature':sig},async *[Symbol.asyncIterator](){yield Buffer.from(payload);}};return handleStandaloneLiveWebhook(req,res,{env:settings,makeStripe:()=>stripe,makeDb:()=>db});};
  assert.equal(await invoke(),200); assert.deepEqual(calls.map(x=>x.name),['claim_live_stripe_reconciliation','finish_live_stripe_reconciliation']);
  assert.equal(calls[1].args.p_status,'active');
  calls.length=0; subscription.latest_invoice.status='open';subscription.latest_invoice.paid=false;
  assert.equal(await invoke(),200);assert.equal(calls[1].args.p_status,'incomplete');
  calls.length=0; subscription.latest_invoice='in_unexpanded';assert.equal(await invoke(),503);assert.equal(calls.length,1);
  calls.length=0; subscription.latest_invoice={livemode:true,customer:'cus_sample',parent:{subscription_details:{subscription:'sub_sample'}},status:'paid',paid:true};
  const invoiceBody=JSON.stringify({id:'evt_invoice',livemode:true,type:'invoice.paid',data:{object:{parent:{subscription_details:{subscription:'sub_sample'}}}}});
  const invoiceSignature=stripe.webhooks.generateTestHeaderString({payload:invoiceBody,secret:env.STRIPE_WEBHOOK_SECRET});
  assert.equal(await invoke({payload:invoiceBody,sig:invoiceSignature}),200);assert.equal(calls[1].args.p_status,'active');
  calls.length=0; assert.equal(await invoke({sig:'bad'}),400); assert.equal(calls.length,0);
  assert.equal(await invoke({settings:{...env,YOKUBO_LIVE_BILLING_ENABLED:'false'}}),503); assert.equal(calls.length,0);
  assert.equal(await invoke({payload:'x'.repeat(65537)}),413); assert.equal(calls.length,0);
  assert.equal(await invoke({method:'GET'}),405);
});
