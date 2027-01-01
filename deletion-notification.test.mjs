import test from 'node:test';
import assert from 'node:assert/strict';
import { sendDeletionTestNotification } from './lib/deletion-notification.mjs';

const configured = { VERCEL_ENV: 'preview', YOKUBO_TEST_RESEND_API_KEY: 'test-secret', YOKUBO_TEST_NOTIFICATION_FROM: 'onboarding@resend.dev' };
test('never sends outside preview or without configuration', async () => {
  let called = false;
  const send = async () => { called = true; return { ok: true }; };
  assert.equal(await sendDeletionTestNotification({ env: { ...configured, VERCEL_ENV: 'production' }, send }), false);
  assert.equal(await sendDeletionTestNotification({ env: { VERCEL_ENV: 'preview' }, send }), false);
  assert.equal(called, false);
});
test('sends a generic notification to the owner', async () => {
  let payload;
  const send = async (_url, options) => { payload = JSON.parse(options.body); return { ok: true }; };
  assert.equal(await sendDeletionTestNotification({ env: configured, send }), true);
  assert.deepEqual(payload.to, ['digitalsolutions.ai01@gmail.com']);
  assert.match(payload.subject, /test/i);
  assert.doesNotMatch(payload.text, /@/);
});
test('delivery errors do not claim success', async () => {
  assert.equal(await sendDeletionTestNotification({ env: configured, send: async () => ({ ok: false }) }), false);
  assert.equal(await sendDeletionTestNotification({ env: configured, send: async () => { throw new Error('unavailable'); } }), false);
});
