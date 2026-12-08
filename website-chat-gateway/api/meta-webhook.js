import { verifyMetaChallenge, verifyMetaSignature } from '../meta-webhook-verification.js';
import { ingestWhatsAppTest } from '../whatsapp-test-ingest.js';

// Meta signs the original bytes, so Vercel must not parse the request body.
export const config = { api: { bodyParser: false } };
const MAX_BYTES = 256 * 1024;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    const challenge = verifyMetaChallenge(req.query['hub.mode'], req.query['hub.verify_token'], process.env.META_VERIFY_TOKEN, req.query['hub.challenge']);
    return challenge === null ? res.status(403).end() : res.status(200).send(challenge);
  }
  if (req.method !== 'POST') return res.status(405).end();
  let size = 0;
  const chunks = [];
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BYTES) return res.status(413).end();
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks);
    if (!verifyMetaSignature(raw, req.headers['x-hub-signature-256'], process.env.META_APP_SECRET)) return res.status(401).end();
    const event = JSON.parse(raw.toString('utf8'));
    if (event.object !== 'whatsapp_business_account' || !Array.isArray(event.entry)) return res.status(400).end();
    if (process.env.YOKUBO_WHATSAPP_TEST_ENABLED !== 'true' || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://czviflglxvhbmmjdphbm.supabase.co' || !process.env.SUPABASE_SERVICE_ROLE_KEY) return res.status(503).end();
    const { createClient } = await import('@supabase/supabase-js');
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    try { await ingestWhatsAppTest(event, db); } catch { return res.status(503).end(); }
    return res.status(200).send('EVENT_RECEIVED');
  } catch {
    return res.status(400).end();
  }
}

