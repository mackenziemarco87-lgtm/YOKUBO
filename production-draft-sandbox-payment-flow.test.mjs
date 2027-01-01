import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import Stripe from 'stripe';
import {beginSandboxCheckout,recoverUncertainSandboxCheckout} from './production-draft/stripe-checkout.mjs';
import {processSandboxStripeEvent} from './production-draft/stripe-webhook.mjs';

test('sandbox checkout and signed webhook write only the test subscription',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key); create table public.billing_subscriptions(stripe_subscription_id text primary key,user_id uuid not null,stripe_customer_id text not null,stripe_price_id text not null,status text not null,trial_end timestamptz,current_period_start timestamptz,current_period_end timestamptz,cancel_at_period_end boolean not null default false,updated_at timestamptz not null default now());
      insert into auth.users values ('00000000-0000-0000-0000-000000000001');`);
    for(const f of ['sandbox-checkout-reservations.sql','sandbox-stripe-reconciliation.sql']) await db.exec(await readFile(new URL(`./production-draft/${f}`,import.meta.url),'utf8'));
    const env={VERCEL_ENV:'preview',YOKUBO_SANDBOX_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co',YOKUBO_SANDBOX_ORIGIN:'https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app',STRIPE_SECRET_KEY:'sk_test_sample',STRIPE_WEBHOOK_SECRET:'whsec_sample'};
    const user={id:'00000000-0000-0000-0000-000000000001',email:'sample@example.test'}, price={id:'price_1UqARdBuFp984Txnise3AvdP',livemode:false,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}};
    const checkout=await beginSandboxCheckout({env,plan:'pro',user,origin:env.YOKUBO_SANDBOX_ORIGIN,price,subscriptions:[],
      claim:async(id,params)=>(await db.query('select public.claim_sandbox_checkout($1,$2::jsonb) as token',[id,JSON.stringify(params)])).rows[0].token,
      create:async(params)=>({id:'cs_test_sample',url:'https://checkout.stripe.com/test',livemode:false,client_reference_id:user.id,metadata:params.metadata}),
      attach:async(id,token,session)=>(await db.query('select public.attach_sandbox_checkout_session($1,$2,$3) as ok',[id,token,session])).rows[0].ok});
    assert.equal(checkout.state,'created');
    const stripe=new Stripe('sk_test_sample'), now=Math.floor(Date.now()/1000), subscription={id:'sub_sample',customer:'cus_sample',livemode:false,status:'active',metadata:{supabase_user_id:user.id},items:{data:[{price,current_period_start:now-60,current_period_end:now+3600}]},trial_end:null,cancel_at_period_end:false};
    const body=JSON.stringify({id:'evt_sample',livemode:false,type:'customer.subscription.updated',data:{object:{id:subscription.id}}}),signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:env.STRIPE_WEBHOOK_SECRET});
    const result=await processSandboxStripeEvent({env,body,signature,verify:(...args)=>stripe.webhooks.constructEvent(...args),claim:async id=>(await db.query('select public.claim_sandbox_stripe_reconciliation($1) as token',[id])).rows[0].token,retrieve:async()=>subscription,finish:async(id,token,r)=>(await db.query('select public.finish_sandbox_stripe_reconciliation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as ok',[id,token,r.user_id,r.stripe_customer_id,r.stripe_price_id,r.status,r.trial_end,r.current_period_start,r.current_period_end,r.cancel_at_period_end])).rows[0].ok});
    assert.equal(result.status,200);
    assert.deepEqual((await db.query('select user_id,status,stripe_price_id from public.billing_subscriptions')).rows,[{user_id:user.id,status:'active',stripe_price_id:price.id}]);
    assert.equal((await processSandboxStripeEvent({env:{...env,NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co'},body,signature})).status,400);
  } finally {await db.close();}
});


test('uncertain sandbox checkout is recovered without creating a duplicate session',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key); create table public.billing_subscriptions(stripe_subscription_id text primary key,user_id uuid not null,status text not null);
    insert into auth.users values ('00000000-0000-0000-0000-000000000001');`);
  await db.exec(await readFile(new URL('./production-draft/sandbox-checkout-reservations.sql',import.meta.url),'utf8'));
  const env={VERCEL_ENV:'preview',YOKUBO_SANDBOX_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co',YOKUBO_SANDBOX_ORIGIN:'https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app',STRIPE_SECRET_KEY:'sk_test_sample'};
  const user={id:'00000000-0000-0000-0000-000000000001',email:'sample@example.test'}, price={id:'price_1UqARdBuFp984Txnise3AvdP',livemode:false,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}};
  const sessions=new Map(),keys=[];
  const create=async(params,options)=>{keys.push(options.idempotencyKey);if(!sessions.has(options.idempotencyKey)) sessions.set(options.idempotencyKey,{id:'cs_test_recovered',url:'https://checkout.stripe.com/test',livemode:false,client_reference_id:user.id,metadata:params.metadata});return sessions.get(options.idempotencyKey)};
  const claim=async(id,params)=>(await db.query('select public.claim_sandbox_checkout($1,$2::jsonb) as token',[id,JSON.stringify(params)])).rows[0].token;
  const attach=async(id,token,idSession)=>(await db.query('select public.attach_sandbox_checkout_session($1,$2,$3) as ok',[id,token,idSession])).rows[0].ok;
  const first=await beginSandboxCheckout({env,plan:'pro',user,origin:env.YOKUBO_SANDBOX_ORIGIN,price,subscriptions:[],claim,create,attach:async()=>false});
  assert.equal(first.state,'reconciliation_required');
  const row=(await db.query('select * from public.read_sandbox_checkout_reservation($1)',[user.id])).rows[0];
  assert.equal(row.session_id,null);
  const second=await recoverUncertainSandboxCheckout({env,reservation:{...row,user_id:user.id},create,attach});
  assert.equal(second.state,'recovered');assert.equal(second.session_id,'cs_test_recovered');
  assert.equal(sessions.size,1);assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
  assert.equal((await db.query('select session_id from public.read_sandbox_checkout_reservation($1)',[user.id])).rows[0].session_id,'cs_test_recovered');
 } finally {await db.close()}
});
