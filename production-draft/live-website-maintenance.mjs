import {timingSafeEqual} from 'node:crypto';

export async function maintainWebsiteRateRecords({env,authorization,prune}) {
  const secret=env.CRON_SECRET;
  const supplied=Buffer.from(authorization || ''), expected=Buffer.from(`Bearer ${secret || ''}`);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied,expected)) return {status:401};
  if (env.VERCEL_ENV !== 'production' || env.YOKUBO_PRODUCTION_WEB_ENABLED !== 'true' ||
      env.NEXT_PUBLIC_SUPABASE_URL !== 'https://pwyvmcjmzfynfcdplmqx.supabase.co' || !env.SUPABASE_SERVICE_ROLE_KEY) return {status:503};
  try { await prune(); return {status:200}; } catch { return {status:503}; }
}
