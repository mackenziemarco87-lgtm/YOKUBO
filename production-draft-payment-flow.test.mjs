import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import Stripe from 'stripe';
import { prepareLiveCheckout } from './production-draft/stripe-checkout.mjs';
import { processLiveStripeEvent } from './production-draft/stripe-webhook.mjs';

test('signed subscription event records a paid plan and a cancellation removes access',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.billing_subscriptions(stripe_subscription_id text primary key,user_id uuid not null,stripe_customer_id text not null,stripe_price_id text not null,status text not null,trial_end timestamptz,current_period_start timestamptz,current_period_end timestamptz,cancel_at_period_end boolean not null default false,updated_at timestamptz not null default now());
      alter table public.billing_subscriptions enable row level security; grant select on public.billing_subscriptions to authenticated;
      create policy own on public.billing_subscriptions to authenticated using(user_id=auth.uid());`);
    for (const f of ['stripe-reconciliation.sql','live-plan-access.sql']) await db.exec(await readFile(new URL(`./production-draft/${f}`,import.meta.url),'utf8'));
    const env={VERCEL_ENV:'production',YOKUBO_LIVE_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co',YOKUBO_PUBLIC_ORIGIN:'https://yokubo-tau.vercel.app',STRIPE_SECRET_KEY:'sk_live_sample',STRIPE_WEBHOOK_SECRET:'whsec_sample',STRIPE_LIVE_PRICE_PRO:'price_1UptMPI663ycMe12miTU3gXa',STRIPE_LIVE_PRICE_PREMIUM:'price_1UptQ3I663ycMe12FqRYCt1v',STRIPE_LIVE_PRICE_HOTEL:'price_1UptQnI663ycMe12fNaD3MtS'};
    const user={id:'00000000-0000-0000-0000-000000000001',email:'sample@example.test'};
    const price={id:env.STRIPE_LIVE_PRICE_PRO,livemode:true,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}};
    assert.ok(prepareLiveCheckout({env,plan:'pro',user,origin:env.YOKUBO_PUBLIC_ORIGIN,price,subscriptions:[]}));
    const now=Math.floor(Date.now()/1000), subscription={id:'sub_sample',customer:'cus_sample',livemode:true,status:'active',latest_invoice:{livemode:true,customer:'cus_sample',parent:{subscription_details:{subscription:'sub_sample'}},status:'paid',paid:true},metadata:{supabase_user_id:user.id},items:{data:[{price,current_period_start:now-60,current_period_end:now+3600}]},trial_end:null,cancel_at_period_end:false};
    const stripe=new Stripe('sk_test_sample');
    const body=JSON.stringify({id:'evt_sample',livemode:true,type:'customer.subscription.updated',data:{object:{id:subscription.id}}});
    const signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:env.STRIPE_WEBHOOK_SECRET});
    const handle=()=>processLiveStripeEvent({env,body,signature,verify:(...args)=>stripe.webhooks.constructEvent(...args),claim:async id=>(await db.query('select public.claim_live_stripe_reconciliation($1) as token',[id])).rows[0].token,retrieve:async()=>subscription,finish:async(id,token,r)=>(await db.query('select public.finish_live_stripe_reconciliation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as ok',[id,token,r.user_id,r.stripe_customer_id,r.stripe_price_id,r.status,r.trial_end,r.current_period_start,r.current_period_end,r.cancel_at_period_end])).rows[0].ok});
    assert.equal((await handle()).status,200);
    await db.exec(`select set_config('request.jwt.claim.sub','${user.id}',false); set role authenticated`);
    assert.equal((await db.query('select public.current_live_plan() as plan')).rows[0].plan,'pro');
    await db.exec('reset role'); subscription.status='canceled';
    assert.equal((await handle()).status,200);
    await db.exec('set role authenticated');
    assert.equal((await db.query('select public.current_live_plan() as plan')).rows[0].plan,null);
  } finally { await db.close(); }
});
