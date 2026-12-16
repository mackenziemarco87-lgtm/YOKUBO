import test from 'node:test';
import assert from 'node:assert/strict';
import { attemptDeletionDelivery } from './lib/deletion-delivery.mjs';
const config = { idempotencyKey: 'deletion/123', apiKey: 'secret', from: 'sender@example.test', to: 'owner@example.test' };
test('requires configuration and does not send without it', async () => {
  let called = false;
  assert.deepEqual(await attemptDeletionDelivery({ ...config, apiKey: '', send: async () => { called = true; } }), { state: 'configuration_error' });
  assert.equal(called, false);
});
test('uses stable idempotency key and distinguishes acceptance from delivery', async () => {
  let headers;
  const result = await attemptDeletionDelivery({ ...config, send: async (_url, init) => { headers = init.headers; return { ok: true, json: async () => ({ id: 'provider-id' }) }; } });
  assert.equal(headers['Idempotency-Key'], config.idempotencyKey);
  assert.deepEqual(result, { state: 'accepted', providerId: 'provider-id' });
});
test('classifies retryable and permanent errors and ambiguous responses', async () => {
  assert.deepEqual(await attemptDeletionDelivery({ ...config, send: async () => ({ ok: false, status: 429 }) }), { state: 'retry', httpStatus: 429 });
  assert.deepEqual(await attemptDeletionDelivery({ ...config, send: async () => ({ ok: false, status: 403 }) }), { state: 'failed', httpStatus: 403 });
  assert.deepEqual(await attemptDeletionDelivery({ ...config, send: async () => { throw new Error('timeout'); } }), { state: 'retry' });
  assert.deepEqual(await attemptDeletionDelivery({ ...config, send: async () => ({ ok: true, json: async () => ({}) }) }), { state: 'retry' });
});
