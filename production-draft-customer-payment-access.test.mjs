import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import Stripe from 'stripe';
import {prepareLiveCheckout} from './production-draft/stripe-checkout.mjs';
import {processLiveStripeEvent} from './production-draft/stripe-webhook.mjs';

test('checkout, signed webhook, workspace, website allowance and cancellation work together',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.workspaces(id uuid primary key default gen_random_uuid(),created_by uuid,name text,created_at timestamptz default now());
      create table public.workspace_members(workspace_id uuid,user_id uuid,role text,primary key(workspace_id,user_id));
      create table public.workspace_invitations(id uuid default gen_random_uuid() primary key,workspace_id uuid,email text,role text,invited_by uuid,status text default 'pending');
      create table public.billing_subscriptions(stripe_subscription_id text primary key,user_id uuid not null,stripe_customer_id text not null,stripe_price_id text not null,status text not null,trial_end timestamptz,current_period_start timestamptz,current_period_end timestamptz,cancel_at_period_end boolean not null default false,updated_at timestamptz not null default now());
      alter table public.billing_subscriptions enable row level security; grant select on public.billing_subscriptions to authenticated;
      create policy own on public.billing_subscriptions to authenticated using(user_id=auth.uid());
      insert into auth.users values ('00000000-0000-0000-0000-000000000001','owner@example.test',now());
      insert into public.workspaces(id,created_by,name) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Hotel');
      insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','owner');`);
    for (const f of ['stripe-reconciliation.sql','live-plan-access.sql','live-workspace-access.sql','live-agents-table.sql','live-ai-credit-tables.sql','live-ai-credit-functions.sql','live-website-chat-limits.sql'])
      await db.exec(await readFile(new URL(`./production-draft/${f}`,import.meta.url),'utf8'));
    await db.exec(`insert into public.hotel_agents(id,workspace_id,name,job,instructions,created_by) values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Assistant','Support','Help','00000000-0000-0000-0000-000000000001');
      insert into public.live_website_chat(public_id,agent_id,enabled) values('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',true);`);
    const user={id:'00000000-0000-0000-0000-000000000001',email:'owner@example.test'};
    const env={VERCEL_ENV:'production',YOKUBO_LIVE_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co',YOKUBO_PUBLIC_ORIGIN:'https://yokubo-tau.vercel.app',STRIPE_SECRET_KEY:'sk_live_sample',STRIPE_WEBHOOK_SECRET:'whsec_sample',STRIPE_LIVE_PRICE_PRO:'price_1UptMPI663ycMe12miTU3gXa',STRIPE_LIVE_PRICE_PREMIUM:'price_1UptQ3I663ycMe12FqRYCt1v',STRIPE_LIVE_PRICE_HOTEL:'price_1UptQnI663ycMe12fNaD3MtS'};
    const price={id:env.STRIPE_LIVE_PRICE_PRO,livemode:true,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}};
    assert.ok(prepareLiveCheckout({env,plan:'pro',user,origin:env.YOKUBO_PUBLIC_ORIGIN,price,subscriptions:[]}));
    const now=Math.floor(Date.now()/1000),subscription={id:'sub_sample',customer:'cus_sample',livemode:true,status:'active',latest_invoice:{livemode:true,customer:'cus_sample',parent:{subscription_details:{subscription:'sub_sample'}},status:'open',paid:false},metadata:{supabase_user_id:user.id},items:{data:[{price,current_period_start:now-60,current_period_end:now+3600}]},trial_end:null,cancel_at_period_end:false};
    const stripe=new Stripe('sk_test_sample'),body=JSON.stringify({id:'evt_sample',livemode:true,type:'customer.subscription.updated',data:{object:{id:subscription.id}}});
    const signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:env.STRIPE_WEBHOOK_SECRET});
    const handle=()=>processLiveStripeEvent({env,body,signature,verify:(...args)=>stripe.webhooks.constructEvent(...args),claim:async id=>(await db.query('select public.claim_live_stripe_reconciliation($1) as token',[id])).rows[0].token,retrieve:async()=>subscription,finish:async(id,token,r)=>(await db.query('select public.finish_live_stripe_reconciliation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as ok',[id,token,r.user_id,r.stripe_customer_id,r.stripe_price_id,r.status,r.trial_end,r.current_period_start,r.current_period_end,r.cancel_at_period_end])).rows[0].ok});
    assert.equal((await handle()).status,200);
    await db.exec(`select set_config('request.jwt.claim.sub','${user.id}',false); set role authenticated`);
    assert.equal((await db.query("select public.is_workspace_member('10000000-0000-0000-0000-000000000001') as ok")).rows[0].ok,false);
    await db.exec('reset role'); subscription.latest_invoice.status='paid'; subscription.latest_invoice.paid=true;
    assert.equal((await handle()).status,200); await db.exec('set role authenticated');
    assert.equal((await db.query("select public.is_workspace_member('10000000-0000-0000-0000-000000000001') as ok")).rows[0].ok,true);
    await db.exec('reset role');
    const rate=async()=> (await db.query("select public.reserve_live_website_rate('30000000-0000-0000-0000-000000000001',$1) ok",['a'.repeat(64)])).rows[0].ok;
    assert.equal(await rate(),true);
    assert.equal((await db.query("select public.reserve_ai_answer_credit('20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001') status")).rows[0].status,'reserved');
    assert.equal((await db.query("select public.finish_ai_answer_credit('40000000-0000-0000-0000-000000000001',true) ok")).rows[0].ok,true);
    subscription.status='canceled'; assert.equal((await handle()).status,200); assert.equal(await rate(),false);
    await db.exec('set role authenticated');
    assert.equal((await db.query("select public.is_workspace_member('10000000-0000-0000-0000-000000000001') as ok")).rows[0].ok,false);
  } finally {await db.close();}
});
