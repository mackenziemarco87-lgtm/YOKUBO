import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(await readFile('app/api/stripe/webhook/route.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
const userId='11111111-1111-4111-8111-111111111111';

function fixture({ setupStatus = 'succeeded', setupCustomer = 'cus_abc123', reference = userId, sessionMode = 'setup' } = {}) {
  const calls = [];
  const session = { id: 'cs_test_abc123', mode: sessionMode, metadata: { purpose: 'separate_free_trial', supabase_user_id: userId }, client_reference_id: reference, customer: 'cus_abc123', setup_intent: 'seti_abc123', status: 'complete', livemode: false, payment_method_types: ['card'] };
  const event = { type: 'checkout.session.completed', created: 1796300000, livemode: false, data: { object: { id: session.id } } };
  class Stripe {
    static errors = { StripeError: class StripeError extends Error {} };
    webhooks = { constructEvent: () => event };
    checkout = { sessions: { retrieve: async () => session } };
    setupIntents = { retrieve: async () => ({ status: setupStatus, customer: setupCustomer, payment_method: 'pm_test', livemode: false }) };
  }
  const exports = {};
  const env = { STRIPE_SECRET_KEY: 'sk_test_mock', STRIPE_WEBHOOK_SECRET: 'whsec_mock', NEXT_PUBLIC_SUPABASE_URL: 'https://czviflglxvhbmmjdphbm.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-key' };
  vm.runInNewContext(code, { exports, process: { env }, Response, Request, Date, console, require(name) { if (name === 'stripe') return Stripe; if (name === '@supabase/supabase-js') return { createClient: () => ({ rpc: async (name, args) => { calls.push({ name, args }); return { error: null }; } }) }; throw Error(name); } });
  const request = () => new Request('https://preview.example/api/stripe/webhook', { method: 'POST', headers: { 'stripe-signature': 'test' }, body: '{}' });
  return { POST: exports.POST, request, calls };
}

test('completed setup starts the trial only after verifying the Stripe customer and card', async () => {
  const f=fixture(); const response=await f.POST(f.request());
  assert.equal(response.status,200); assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].name,'start_sandbox_free_trial');
  assert.equal(f.calls[0].args.target_user,userId);
  assert.equal(f.calls[0].args.stripe_customer,'cus_abc123');
});

test('unverified card, wrong customer, and mismatched account do not start a trial', async () => {
  for (const options of [{ setupStatus: 'requires_payment_method' }, { setupCustomer: 'cus_wrong' }, { reference: '22222222-2222-4222-8222-222222222222' }]) {
    const f=fixture(options); assert.equal((await f.POST(f.request())).status,400); assert.equal(f.calls.length,0);
  }
});

test('subscription checkout completion is not treated as a free trial', async () => {
  const f=fixture({ sessionMode:'subscription' }); assert.equal((await f.POST(f.request())).status,200); assert.equal(f.calls.length,0);
});

