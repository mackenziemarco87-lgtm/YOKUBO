import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('live credits enforce plan allowance and settle each answer once',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key);
      create table public.workspaces(id uuid primary key,created_by uuid not null);
      create table public.billing_subscriptions(stripe_subscription_id text primary key,user_id uuid,stripe_price_id text,status text,trial_end timestamptz,current_period_start timestamptz,current_period_end timestamptz);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001');
      insert into public.workspaces values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001');
      insert into public.billing_subscriptions values ('sub_fixture','00000000-0000-0000-0000-000000000001','price_1UptMPI663ycMe12miTU3gXa','active',null,now()-interval '1 day',now()+interval '1 day');`);
    await db.exec(await readFile(new URL('./production-draft/live-agents-table.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('./production-draft/live-ai-credit-tables.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('./production-draft/live-ai-credit-functions.sql',import.meta.url),'utf8'));
    await db.exec("insert into public.hotel_agents(id,workspace_id,name,job,instructions,created_by) values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','A','Support','Help','00000000-0000-0000-0000-000000000001')");
    const agent='20000000-0000-0000-0000-000000000001';
    const id=n=>`30000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
    const reserve=async n=>(await db.query('select public.reserve_ai_answer_credit($1,$2) as status',[agent,id(n)])).rows[0].status;
    const finish=async(n,answered)=>(await db.query('select public.finish_ai_answer_credit($1,$2) as ok',[id(n),answered])).rows[0].ok;
    assert.equal(await reserve(1),'reserved'); assert.equal(await reserve(1),'duplicate');
    assert.equal(await finish(1,true),true); assert.equal(await finish(1,true),true);
    assert.equal((await db.query('select units_used from public.ai_usage_periods')).rows[0].units_used,1);
    await db.exec('update public.ai_usage_periods set units_used=999');
    assert.equal(await reserve(2),'reserved'); assert.equal(await reserve(3),'limit');
    assert.equal(await finish(2,false),true); assert.equal(await reserve(3),'reserved'); assert.equal(await finish(3,false),true);
    await db.exec("update public.billing_subscriptions set stripe_price_id='price_1UptQ3I663ycMe12FqRYCt1v'; update public.ai_usage_periods set units_used=2999");
    assert.equal(await reserve(4),'reserved'); assert.equal(await reserve(5),'limit'); assert.equal(await finish(4,true),true);
    await db.exec("update public.billing_subscriptions set stripe_price_id='price_1UptQnI663ycMe12fNaD3MtS',current_period_start=now()-interval '2 days'");
    assert.equal(await reserve(6),'reserved'); assert.equal(await finish(6,false),true);
    await db.exec("update public.billing_subscriptions set status='canceled'");
    assert.equal(await reserve(7),'unavailable');
    await db.exec('set role authenticated');
    await assert.rejects(reserve(8),/permission denied/);
  } finally {await db.close();}
});
