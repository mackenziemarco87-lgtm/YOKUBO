// This module is a draft and is not connected to the public AI endpoint.
// It deliberately has no fallback to sandbox credentials or models.
export function getLiveAiConfig(env) {
  if (env.VERCEL_ENV !== 'production' || env.YOKUBO_PRODUCTION_WEB_ENABLED !== 'true' || env.YOKUBO_LIVE_AI_ENABLED !== 'true') return null;
  if (env.NEXT_PUBLIC_SUPABASE_URL !== 'https://pwyvmcjmzfynfcdplmqx.supabase.co') return null;
  if (typeof env.SUPABASE_SERVICE_ROLE_KEY !== 'string' || !env.SUPABASE_SERVICE_ROLE_KEY.trim()) return null;
  const key = env.YOKUBO_LIVE_OPENROUTER_KEY;
  const model = env.YOKUBO_LIVE_OPENROUTER_MODEL;
  if (typeof key !== 'string' || !key.trim() || key !== key.trim()) return null;
  // Production uses one explicitly selected paid model. Free models remain
  // confined to preview testing; there is no fallback to another model.
  if (model !== 'openai/gpt-4.1-mini') return null;
  return { key, model, provider: { data_collection:'deny', zdr:true, max_price:{prompt:0.4, completion:1.6} } };
}
