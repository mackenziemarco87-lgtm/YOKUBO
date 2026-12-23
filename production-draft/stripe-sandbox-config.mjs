// Separate preview-only sandbox configuration. Never accepts live credentials,
// the production database, or an arbitrary origin.
export function getSandboxBillingConfig(env) {
  const origin='https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app';
  if (env.VERCEL_ENV!=='preview' || env.YOKUBO_SANDBOX_BILLING_ENABLED!=='true' || env.NEXT_PUBLIC_SUPABASE_URL!=='https://czviflglxvhbmmjdphbm.supabase.co' || env.YOKUBO_SANDBOX_ORIGIN!==origin || !/^(sk|rk)_test_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY || '')) return null;
  return { origin, prices:{pro:'price_1UgAJMBuFp984TxnNQJI9Jn7',premium:'price_1UgAMGBuFp984TxniKRD3wxh',hotel:'price_1UjOQXBuFp984Txnyd7RKGKZ'}, amounts:{pro:2500,premium:4999,hotel:4500} };
}

export function isExpectedSandboxPrice(price, plan, config, { requireActive = true } = {}) {
  return Boolean(config && Object.hasOwn(config.prices,plan) && price?.id===config.prices[plan] && price.livemode===false && (!requireActive || price.active===true) && price.currency==='eur' && price.unit_amount===config.amounts[plan] && price.type==='recurring' && price.recurring?.interval==='month' && price.recurring?.interval_count===1);
}
