import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('staged credit tables preserve subscriptions and block direct client access',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create table public.billing_subscriptions(stripe_subscription_id text primary key);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001');
      insert into public.billing_subscriptions values ('sub_existing');`);
    const sql=await readFile(new URL('./production-draft/live-ai-credit-tables.sql',import.meta.url),'utf8');
    await db.exec(sql); await db.exec(sql);
    await db.exec("insert into public.ai_usage_periods(subscription_id,owner_id,period_start,period_end) values('sub_existing','00000000-0000-0000-0000-000000000001',now(),now()+interval '1 day')");
    await assert.rejects(db.exec("insert into public.ai_usage_periods(subscription_id,owner_id,period_start,period_end,units_used) values('sub_existing','00000000-0000-0000-0000-000000000001',now()+interval '2 days',now()+interval '3 days',-1)"),/check constraint/);
    assert.equal((await db.query('select count(*)::int as n from public.billing_subscriptions')).rows[0].n,1);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.ai_usage_periods'),/permission denied/);
    await assert.rejects(db.query('select * from public.ai_credit_reservations'),/permission denied/);
  } finally {await db.close();}
});
