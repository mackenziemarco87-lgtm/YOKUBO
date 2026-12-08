import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('sandbox workspace access follows current subscription state without deleting workspace data', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;
      create table public.workspaces(id uuid primary key, created_by uuid not null);
      create table public.billing_subscriptions(user_id uuid, stripe_price_id text, status text, trial_end timestamptz, current_period_end timestamptz, cancel_at_period_end boolean);
      insert into public.workspaces values ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');`);
    await db.exec(await readFile('supabase/migrations/20270110000000_sandbox_subscription_access.sql','utf8'));
    const allowed = async () => (await db.query("select public.sandbox_workspace_access('11111111-1111-4111-8111-111111111111') as allowed")).rows[0].allowed;
    assert.equal(await allowed(), true, 'legacy workspace without a recognized plan remains available');
    await db.exec("insert into public.billing_subscriptions values ('22222222-2222-4222-8222-222222222222','sandbox_free_trial','trialing',now()+interval '1 day',now()+interval '1 day',false)");
    assert.equal(await allowed(), true, 'unexpired trial');
    await db.exec("update public.billing_subscriptions set trial_end=now()-interval '1 second'");
    assert.equal(await allowed(), false, 'expired trial');
    await db.exec("insert into public.billing_subscriptions values ('22222222-2222-4222-8222-222222222222','price_1UgAJMBuFp984TxnNQJI9Jn7','active',null,now()+interval '1 day',true)");
    assert.equal(await allowed(), true, 'scheduled cancellation retains paid-period access');
    await db.exec("update public.billing_subscriptions set current_period_end=now()-interval '1 second' where status='active'");
    assert.equal(await allowed(), false, 'ended billing period');
    await db.exec("update public.billing_subscriptions set current_period_end=now()+interval '1 month' where status='active'");
    assert.equal(await allowed(), true, 'renewed period');
    await db.exec("update public.billing_subscriptions set status='canceled' where status='active'");
    assert.equal(await allowed(), false, 'cancelled subscription');
    assert.equal((await db.query('select count(*)::int as count from public.workspaces')).rows[0].count, 1, 'workspace remains stored');
  } finally { await db.close(); }
});
