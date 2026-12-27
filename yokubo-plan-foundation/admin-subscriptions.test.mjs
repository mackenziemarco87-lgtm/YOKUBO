import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('only an explicitly approved administrator can list subscriptions', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table public.billing_subscriptions(user_id uuid, stripe_price_id text, status text, current_period_end timestamptz, trial_end timestamptz, updated_at timestamptz);
      insert into auth.users values ('11111111-1111-4111-8111-111111111111','owner@example.com'), ('22222222-2222-4222-8222-222222222222','customer@example.com');
      insert into public.billing_subscriptions values ('22222222-2222-4222-8222-222222222222','sandbox_free_trial','trialing',now(),now(),now());`);
    await db.exec(await readFile('supabase/migrations/20270109000000_admin_subscriptions.sql', 'utf8'));
    await db.exec("select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false)");
    await assert.rejects(db.query('select * from public.admin_test_subscriptions()'), /Access denied/);
    await db.exec("insert into public.platform_admins values ('11111111-1111-4111-8111-111111111111'); select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false)");
    const result = await db.query('select * from public.admin_test_subscriptions()');
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].account_email, 'customer@example.com');
    await db.exec('set role authenticated');
    await assert.rejects(db.exec("insert into public.platform_admins values ('22222222-2222-4222-8222-222222222222')"), /permission denied/);
  } finally { await db.close(); }
});

