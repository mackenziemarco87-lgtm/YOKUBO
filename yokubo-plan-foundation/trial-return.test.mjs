import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(await readFile('app/api/stripe/trial-return/route.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
const userId='11111111-1111-4111-8111-111111111111';
function fixture({ reference = userId, setupStatus = 'succeeded', started = true, existingSession = false } = {}) {
  const calls = [];
  const session = { id: 'cs_test_abc123', mode: 'setup', metadata: { purpose: 'separate_free_trial', supabase_user_id: userId }, client_reference_id: reference, customer: 'cus_abc123', setup_intent: 'seti_abc123', status: 'complete', livemode: false, payment_method_types: ['card'], created: Math.floor(Date.now()/1000) };
  class Stripe { checkout = { sessions: { retrieve: async () => session } }; setupIntents = { retrieve: async () => ({ status: setupStatus, customer: 'cus_abc123', payment_method: 'pm_test', livemode: false }) }; }
  const exports = {};
  const env = { VERCEL_ENV:'preview', STRIPE_SECRET_KEY:'sk_test_mock', NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'test-key' };
  vm.runInNewContext(code, { exports, process: { env }, Response, Request, URL, Date, require(name) {
    if (name === 'stripe') return Stripe;
    if (name === '@/lib/supabase/server') return { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: userId } } }) }, from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: existingSession ? { stripe_subscription_id: 'trial_existing' } : null }) }) }) };
    if (name === '@supabase/supabase-js') return { createClient: () => ({ rpc: async (name, args) => { calls.push({ name, args }); return { data: started, error: null }; } }) };
    throw Error(name);
  } });
  return { GET:exports.GET, calls, request: () => new Request('https://preview.example/api/stripe/trial-return?session_id=cs_test_abc123') };
}
test('return from Stripe activates only the signed-in user’s verified setup', async () => {
  const f=fixture(); const response=await f.GET(f.request());
  assert.equal(response.status,303); assert.match(response.headers.get('location'),/trial=success/);
  assert.equal(f.calls[0].name,'start_sandbox_free_trial'); assert.equal(f.calls[0].args.target_user,userId);
});
test('wrong account or incomplete card setup never activates a trial', async () => {
  for (const options of [{reference:'22222222-2222-4222-8222-222222222222'}, {setupStatus:'requires_payment_method'}, {started:false}]) {
    const f=fixture(options); const response=await f.GET(f.request()); assert.match(response.headers.get('location'),/trial=error/);
    if (options.started !== false) assert.equal(f.calls.length,0);
  }
});
test('a session already recorded by the webhook completes the redirect safely', async () => {
  const f=fixture({ started:false, existingSession:true }); const response=await f.GET(f.request());
  assert.match(response.headers.get('location'),/trial=success/);
});

