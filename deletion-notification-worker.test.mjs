import test from 'node:test';
import assert from 'node:assert/strict';
import { processOneDeletionNotification } from './lib/deletion-notification-worker.mjs';
const env = { VERCEL_ENV: 'preview', YOKUBO_TEST_RESEND_API_KEY: 'test', YOKUBO_TEST_NOTIFICATION_FROM: 'sender@example.test' };
test('does not claim work outside sandbox', async () => {
  let called = false;
  assert.deepEqual(await processOneDeletionNotification({ env: { ...env, VERCEL_ENV: 'production' }, claim: async () => { called = true; }, finish: async () => true }), { state: 'not_configured' });
  assert.equal(called, false);
});
test('records retryable failure and preserves stable request key', async () => {
  let params; let key;
  const result = await processOneDeletionNotification({ env, claim: async () => ({ id: 3, request_id: 7, lease_token: 'lease' }), finish: async (...args) => { params = args; return true; }, send: async (_, options) => { key = options.headers['Idempotency-Key']; return { ok: false, status: 429 }; } });
  assert.equal(key, 'yokubo-test-deletion/7');
  assert.deepEqual(params, [3, 'lease', 'retry', null, 429]);
  assert.deepEqual(result, { state: 'retry' });
});
test('reports lost leases instead of claiming success', async () => {
  const result = await processOneDeletionNotification({ env, claim: async () => ({ id: 3, request_id: 7, lease_token: 'lease' }), finish: async () => false, send: async () => ({ ok: true, json: async () => ({ id: 'm' }) }) });
  assert.deepEqual(result, { state: 'lease_lost' });
});
