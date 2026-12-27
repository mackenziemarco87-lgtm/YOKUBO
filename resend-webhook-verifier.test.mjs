import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyResendWebhook } from './lib/resend-webhook-verifier.mjs';

const key = Buffer.from('local test signing key');
const base = { rawBody: '{"type":"email.delivered"}', id: 'msg_123', timestamp: '1700000000', secret: `whsec_${key.toString('base64')}`, now: 1700000000000 };
const sig = createHmac('sha256', key).update(`${base.id}.${base.timestamp}.${base.rawBody}`).digest('base64');
test('accepts a valid signature and multiple signature versions', () => {
  assert.equal(verifyResendWebhook({ ...base, signature: `v0,ignored v1,${sig}` }), true);
});
test('rejects tampering, malformed secrets and stale events', () => {
  assert.equal(verifyResendWebhook({ ...base, rawBody: '{}', signature: `v1,${sig}` }), false);
  assert.equal(verifyResendWebhook({ ...base, secret: 'invalid', signature: `v1,${sig}` }), false);
  assert.equal(verifyResendWebhook({ ...base, now: base.now + 301000, signature: `v1,${sig}` }), false);
  assert.equal(verifyResendWebhook({ ...base, signature: 'v1,broken' }), false);
});
