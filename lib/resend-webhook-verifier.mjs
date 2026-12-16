import { createHmac, timingSafeEqual } from 'node:crypto';

// Verify the exact raw body. Never trust a parsed payload before verification.
export function verifyResendWebhook({ rawBody, id, timestamp, signature, secret, now = Date.now() }) {
  if (typeof rawBody !== 'string' || typeof id !== 'string' || !id || typeof timestamp !== 'string' || !/^\d+$/.test(timestamp) || typeof signature !== 'string' || typeof secret !== 'string' || !secret.startsWith('whsec_')) return false;
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Math.floor(now / 1000) - seconds) > 300) return false;
  const encoded = secret.slice(6);
  if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const key = Buffer.from(encoded, 'base64');
  if (!key.length) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest();
  return signature.split(/\s+/).some(item => {
    const [version, value] = item.split(',');
    if (version !== 'v1' || !value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
    const actual = Buffer.from(value, 'base64');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}
