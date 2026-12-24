import test from 'node:test';
import assert from 'node:assert/strict';
import { getSandboxBillingConfig, isExpectedSandboxPrice } from './production-draft/stripe-sandbox-config.mjs';

const env={VERCEL_ENV:'preview',YOKUBO_SANDBOX_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co',YOKUBO_SANDBOX_ORIGIN:'https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app',STRIPE_SECRET_KEY:'sk_test_sample'};
test('sandbox configuration cannot use production data or live keys',()=>{
  assert.ok(getSandboxBillingConfig(env));
  assert.ok(getSandboxBillingConfig({...env,YOKUBO_SANDBOX_ORIGIN:'https://yokubo-git-codex-sandbox-billing-isolated-mackenziemarco87-lgtm.vercel.app'}));
  for (const change of [{VERCEL_ENV:'production'},{STRIPE_SECRET_KEY:'sk_live_sample'},{NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co'},{YOKUBO_SANDBOX_ORIGIN:'https://example.com'},{YOKUBO_SANDBOX_BILLING_ENABLED:'false'}]) assert.equal(getSandboxBillingConfig({...env,...change}),null);
});
test('Stripe sandbox Pro price must match the updated VAT-inclusive amount and mode',()=>{
  const config=getSandboxBillingConfig(env), price={id:config.prices.pro,livemode:false,active:true,currency:'eur',unit_amount:3000,tax_behavior:'inclusive',type:'recurring',recurring:{interval:'month',interval_count:1}};
  assert.equal(isExpectedSandboxPrice(price,'pro',config),true);
  assert.equal(isExpectedSandboxPrice({...price,livemode:true},'pro',config),false);
  assert.equal(isExpectedSandboxPrice({...price,unit_amount:2500},'pro',config),false);
});

