import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(await readFile('app/plans/actions.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
const origin = 'https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app';
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'test@example.com' };

function fixture(records = []) {
  const calls = [];
  const query = { select() { return this; }, eq() { return this; }, order() { return this; }, then(resolve) { return Promise.resolve({ data: records, error: null }).then(resolve); } };
  class Stripe {
    prices = { retrieve: async id => ({ id, active: true, currency: 'eur', unit_amount: 2500, recurring: { interval: 'month' }, livemode: false }) };
    customers = { create: async () => ({ id: 'cus_abc123' }) };
    checkout = { sessions: { create: async params => { calls.push(params); return { url: 'https://checkout.stripe.com/test' }; } } };
  }
  const exports = {};
  const redirect = destination => { const error = new Error(destination); error.digest = 'NEXT_REDIRECT'; throw error; };
  vm.runInNewContext(code, { exports, process: { env: { VERCEL_ENV: 'preview', STRIPE_SECRET_KEY: 'sk_test_mock' } }, URL, Date, console, require(name) {
    if (name === 'stripe') return Stripe;
    if (name === 'next/headers') return { headers: async () => ({ get: () => origin }) };
    if (name === 'next/navigation') return { redirect };
    if (name === '@/lib/supabase/server') return { createClient: async () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) }, from: () => query }) };
    if (name === '@supabase/supabase-js') return { createClient() { throw Error('Not used'); } };
    throw Error(name);
  } });
  return { actions: exports, calls };
}

test('free trial collects a card in setup mode without creating a paid subscription', async () => {
  const f = fixture();
  await assert.rejects(f.actions.startFreeTrial(), /checkout\.stripe\.com/);
  assert.equal(f.calls[0].mode, 'setup');
  assert.equal(f.calls[0].metadata.purpose, 'separate_free_trial');
  assert.equal(f.calls[0].client_reference_id, user.id);
  assert.equal(f.calls[0].customer, 'cus_abc123');
  assert.equal(f.calls[0].subscription_data, undefined);
  assert.equal(f.calls[0].line_items, undefined);
  assert.deepEqual(Array.from(f.calls[0].payment_method_types), ['card']);
});

test('Pro checkout starts a paid subscription without adding another trial', async () => {
  const f = fixture();
  await assert.rejects(f.actions.startTestCheckout({ get: () => 'pro' }), /checkout\.stripe\.com/);
  assert.equal(f.calls[0].mode, 'subscription');
  assert.equal(f.calls[0].subscription_data.trial_period_days, undefined);
  assert.equal(f.calls[0].line_items[0].price, 'price_1UgAJMBuFp984TxnNQJI9Jn7');
});

test('an active trial blocks paid checkout and an already-used trial cannot restart', async () => {
  const active = fixture([{ stripe_price_id: 'sandbox_free_trial', status: 'trialing', trial_end: '2099-01-01T00:00:00Z' }]);
  await assert.rejects(active.actions.startTestCheckout({ get: () => 'pro' }), /error=active/);
  assert.equal(active.calls.length, 0);
  const used = fixture([{ stripe_price_id: 'sandbox_free_trial', status: 'trialing', trial_end: '2020-01-01T00:00:00Z' }]);
  await assert.rejects(used.actions.startFreeTrial(), /error=trial_used/);
  assert.equal(used.calls.length, 0);
});

test('after the trial the customer can choose a paid plan with no second trial', async () => {
  const f = fixture([{ stripe_price_id: 'sandbox_free_trial', status: 'trialing', trial_end: '2020-01-01T00:00:00Z', stripe_customer_id: 'cus_abc123' }]);
  await assert.rejects(f.actions.startTestCheckout({ get: () => 'pro' }), /checkout\.stripe\.com/);
  assert.equal(f.calls[0].customer, 'cus_abc123');
  assert.equal(f.calls[0].subscription_data.trial_period_days, undefined);
});

