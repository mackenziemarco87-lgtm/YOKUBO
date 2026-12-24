// Production access is deliberately opt-in; preview must never connect to customer data.
export function isAllowedDeploymentDatabase(env) {
  if (env.VERCEL_ENV === 'production') {
    return env.YOKUBO_PRODUCTION_WEB_ENABLED === 'true' && env.NEXT_PUBLIC_SUPABASE_URL === 'https://pwyvmcjmzfynfcdplmqx.supabase.co';
  }
  return env.NEXT_PUBLIC_SUPABASE_URL === 'https://czviflglxvhbmmjdphbm.supabase.co';
}
