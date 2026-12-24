import test from 'node:test';
import assert from 'node:assert/strict';
import { getSandboxBillingConfig, isExpectedSandboxPrice } from './production-draft/stripe-sandbox-config.mjs';

const config = getSandboxBillingConfig({VERCEL_ENV:'preview',YOKUBO_SANDBOX_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co',YOKUBO_SANDBOX_ORIGIN:'https://yokubo-git-codex-sandbox-billing-isolated-mackenziemarco87-lgtm.vercel.app',STRIPE_SECRET_KEY:'sk_test_example'});
const price = (id, amount, tax='inclusive') => ({id,unit_amount:amount,tax_behavior:tax,livemode:false,active:true,currency:'eur',type:'recurring',recurring:{interval:'month',interval_count:1}});

test('new test prices match the requested VAT-inclusive amounts', () => {
  assert.ok(isExpectedSandboxPrice(price('price_1UqARdBuFp984Txnise3AvdP',3000),'pro',config));
  assert.ok(isExpectedSandboxPrice(price('price_1UqARrBuFp984TxngLWVBMMl',7999),'hotel',config));
  assert.ok(!isExpectedSandboxPrice(price('price_1UqARrBuFp984TxngLWVBMMl',7999,'exclusive'),'hotel',config));
});

test('old prices can reconcile existing subscriptions but cannot start new checkout', () => {
  for (const [plan,id,amount,tax] of [['pro','price_1UgAJMBuFp984TxnNQJI9Jn7',2500,'inclusive'],['hotel','price_1UjOQXBuFp984Txnyd7RKGKZ',4500,'exclusive']]) {
    assert.ok(!isExpectedSandboxPrice(price(id,amount,tax),plan,config));
    assert.ok(isExpectedSandboxPrice(price(id,amount,tax),plan,config,{requireActive:false}));
  }
});
