import test from 'node:test';
import assert from 'node:assert/strict';
import {handleNotificationSchedule} from '../lib/notification-scheduler.mjs';

test('scheduled notifications require the secret and use the production worker',async()=>{
  let runs=0;
  const options={env:{VERCEL_ENV:'production',CRON_SECRET:'test-secret'},runProduction:async()=>{runs++;return {state:'idle'};},runSandbox:async()=>{throw Error('wrong worker');}};
  assert.equal((await handleNotificationSchedule({...options,authorization:null})).status,401);
  assert.equal((await handleNotificationSchedule({...options,authorization:'Bearer wrong'})).status,401);
  assert.equal(runs,0);
  assert.equal((await handleNotificationSchedule({...options,authorization:'Bearer test-secret'})).status,200);
  assert.equal(runs,1);
  assert.equal((await handleNotificationSchedule({...options,authorization:'Bearer test-secret',runProduction:async()=>({state:'authorization_unavailable'})})).status,503);
  assert.equal((await handleNotificationSchedule({...options,authorization:'Bearer test-secret',runProduction:async()=>{throw Error('secret');}})).body,'Temporary error');
});

test('sandbox jobs are limited to the intended preview branch',async()=>{
  let runs=0;
  const options={authorization:'Bearer test-secret',env:{VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'other',CRON_SECRET:'test-secret'},runProduction:async()=>{throw Error('wrong worker');},runSandbox:async()=>{runs++;return {state:'idle'};}};
  assert.equal((await handleNotificationSchedule(options)).status,503);
  assert.equal(runs,0);
  options.env.VERCEL_GIT_COMMIT_REF='codex/admin-subscription-filters';
  assert.equal((await handleNotificationSchedule(options)).status,200);
  assert.equal(runs,1);
});
