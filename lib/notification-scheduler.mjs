import { timingSafeEqual } from 'node:crypto';

export async function handleNotificationSchedule({authorization, env=process.env, runProduction, runSandbox}) {
  const secret=env.CRON_SECRET;
  const supplied=Buffer.from(authorization ?? '');
  const expected=Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied,expected)) return {status:401,body:'Unauthorized'};
  if (env.VERCEL_ENV === 'production') {
    try {
      const {state}=await runProduction();
      return ['disabled','verified','idle','batch_complete'].includes(state)
        ? {status:200,body:'OK'} : {status:503,body:'Unavailable'};
    } catch { return {status:503,body:'Temporary error'}; }
  }
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== 'codex/admin-subscription-filters') return {status:503,body:'Unavailable'};
  try {
    for (let i=0;i<10;i++) {
      const {state}=await runSandbox();
      if (state === 'idle') break;
      if (['not_configured','authorization_unavailable','lease_lost'].includes(state)) return {status:503,body:'Unavailable'};
    }
    return {status:200,body:'OK'};
  } catch { return {status:503,body:'Temporary error'}; }
}
