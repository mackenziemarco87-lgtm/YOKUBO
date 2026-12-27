// Separate preview-only sandbox configuration. Never accepts live credentials,
// the production database, or an arbitrary origin.
export function getSandboxBillingConfig(env) {
  const allowedOrigins=['https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app','https://yokubo-git-codex-sandbox-billing-isolated-mackenziemarco87-lgtm.vercel.app'];
  const origin=env.YOKUBO_SANDBOX_ORIGIN;
  if (env.VERCEL_ENV!=='preview' || env.YOKUBO_SANDBOX_BILLING_ENABLED!=='true' || env.NEXT_PUBLIC_SUPABASE_URL!=='https://czviflglxvhbmmjdphbm.supabase.co' || !allowedOrigins.includes(origin) || !/^(sk|rk)_test_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY || '')) return null;
  return { origin, prices:{pro:'price_1UqARdBuFp984Txnise3AvdP',premium:'price_1UgAMGBuFp984TxniKRD3wxh',hotel:'price_1UqARrBuFp984TxngLWVBMMl'}, amounts:{pro:3000,premium:4999,hotel:7999} };
}

export function isExpectedSandboxPrice(price, plan, config, { requireActive = true } = {}) {
  const legacy={pro:{id:'price_1UgAJMBuFp984TxnNQJI9Jn7',amount:2500},hotel:{id:'price_1UjOQXBuFp984Txnyd7RKGKZ',amount:4500}};
  const current=config && Object.hasOwn(config.prices,plan) && price?.id===config.prices[plan] && price.unit_amount===config.amounts[plan] && price.tax_behavior==='inclusive';
  const historical=!requireActive && legacy[plan] && price?.id===legacy[plan].id && price.unit_amount===legacy[plan].amount;
  return Boolean((current || historical) && price.livemode===false && (!requireActive || price.active===true) && price.currency==='eur' && price.type==='recurring' && price.recurring?.interval==='month' && price.recurring?.interval_count===1);
}

