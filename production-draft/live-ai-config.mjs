// This module is a draft and is not connected to the public AI endpoint.
// It deliberately has no fallback to sandbox credentials or models.
export function getLiveAiConfig(env) {
  if (env.VERCEL_ENV !== 'production' || env.YOKUBO_PRODUCTION_WEB_ENABLED !== 'true' || env.YOKUBO_LIVE_AI_ENABLED !== 'true') return null;
  if (env.NEXT_PUBLIC_SUPABASE_URL !== 'https://pwyvmcjmzfynfcdplmqx.supabase.co') return null;
  if (typeof env.SUPABASE_SERVICE_ROLE_KEY !== 'string' || !env.SUPABASE_SERVICE_ROLE_KEY.trim()) return null;
  const key = env.YOKUBO_LIVE_OPENROUTER_KEY;
  const model = env.YOKUBO_LIVE_OPENROUTER_MODEL;
  if (typeof key !== 'string' || !key.trim() || key !== key.trim()) return null;
  // Only an explicitly selected free model is permitted by this draft.
  if (typeof model !== 'string' || model !== model.trim() || !/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*:free$/i.test(model)) return null;
  return { key, model };
}
