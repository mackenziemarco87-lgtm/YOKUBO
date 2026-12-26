import test from 'node:test';
import assert from 'node:assert/strict';
import {maintainWebsiteRateRecords} from './production-draft/live-website-maintenance.mjs';

test('maintenance requires the secret and exact production database',async()=>{
  const env={CRON_SECRET:'test-secret',VERCEL_ENV:'production',YOKUBO_PRODUCTION_WEB_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test'};
  let calls=0; const prune=async()=>{calls++;};
  assert.equal((await maintainWebsiteRateRecords({env,authorization:'Bearer wrong',prune})).status,401);
  assert.equal((await maintainWebsiteRateRecords({env:{...env,VERCEL_ENV:'preview'},authorization:'Bearer test-secret',prune})).status,503);
  assert.equal((await maintainWebsiteRateRecords({env:{...env,NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co'},authorization:'Bearer test-secret',prune})).status,503);
  assert.equal(calls,0);
  assert.equal((await maintainWebsiteRateRecords({env,authorization:'Bearer test-secret',prune})).status,200);
  assert.equal(calls,1);
  assert.equal((await maintainWebsiteRateRecords({env,authorization:'Bearer test-secret',prune:async()=>{throw new Error('failed');}})).status,503);
});
