import { createHmac, timingSafeEqual } from 'node:crypto';

export const config = { api: { bodyParser: false } };
const allowed = new Set(['email.delivered', 'email.bounced', 'email.failed', 'email.suppressed', 'email.delivery_delayed']);
export function validSignature({ raw, id, timestamp, signature, secret, now = Date.now() }) {
  if (typeof raw !== 'string' || typeof id !== 'string' || !id || typeof timestamp !== 'string' || !/^\d+$/.test(timestamp) || typeof signature !== 'string' || typeof secret !== 'string' || !secret.startsWith('whsec_')) return false;
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Math.floor(now / 1000) - seconds) > 300) return false;
  const encoded = secret.slice(6);
  if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const key = Buffer.from(encoded, 'base64');
  if (!key.length) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${raw}`).digest();
  return signature.split(/\s+/).some(part => {
    const [version, value] = part.split(',');
    if (version !== 'v1' || !value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
    const actual = Buffer.from(value, 'base64');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, YOKUBO_TEST_RESEND_WEBHOOK_SECRET: secret } = process.env;
  if (url !== 'https://czviflglxvhbmmjdphbm.supabase.co' || !key || !secret) return res.status(503).end();
  try {
    let size = 0; const chunks = [];
    for await (const chunk of req) { size += chunk.length; if (size > 65536) return res.status(413).end(); chunks.push(chunk); }
    const raw = Buffer.concat(chunks).toString('utf8');
    const id = req.headers['svix-id'];
    if (!validSignature({ raw, id, timestamp: req.headers['svix-timestamp'], signature: req.headers['svix-signature'], secret })) return res.status(401).end();
    let event; try { event = JSON.parse(raw); } catch { return res.status(400).end(); }
    if (typeof event.type !== 'string' || !allowed.has(event.type)) return res.status(200).end();
    if (id.length > 200 || typeof event.data?.email_id !== 'string' || event.data.email_id.length > 200 || typeof event.created_at !== 'string' || !Number.isFinite(Date.parse(event.created_at))) return res.status(400).end();
    const { createClient } = await import('@supabase/supabase-js');
    const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error } = await db.rpc('record_deletion_test_delivery_event', { event_id_input: id, provider_id_input: event.data.email_id, event_type_input: event.type, event_time_input: event.created_at });
    return res.status(error ? 503 : 200).end();
  } catch { return res.status(503).end(); }
}

