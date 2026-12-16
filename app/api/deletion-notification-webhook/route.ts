import { createClient } from "@supabase/supabase-js";
import { verifyResendWebhook } from "@/lib/resend-webhook-verifier.mjs";

export const runtime = "nodejs";
const allowed = new Set(["email.delivered", "email.bounced", "email.failed", "email.suppressed", "email.delivery_delayed"]);
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, secret = process.env.YOKUBO_TEST_RESEND_WEBHOOK_SECRET;
  if (process.env.VERCEL_ENV !== "preview" || url !== "https://czviflglxvhbmmjdphbm.supabase.co" || !key || !secret) return new Response("Unavailable", { status: 503 });
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > 65536) return new Response("Too large", { status: 413 });
  if (!request.body) return new Response("Empty body", { status: 400 });
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 65536) { await reader.cancel(); return new Response("Too large", { status: 413 }); }
    chunks.push(value);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  const id = request.headers.get("svix-id");
  if (!verifyResendWebhook({ rawBody: body, id, timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature"), secret })) return new Response("Invalid signature", { status: 401 });
  let event: { type?: unknown; created_at?: unknown; data?: { email_id?: unknown } };
  try { event = JSON.parse(body); } catch { return new Response("Invalid JSON", { status: 400 }); }
  if (typeof event.type !== "string" || !allowed.has(event.type)) return new Response("Ignored", { status: 200 });
  if (!id || id.length > 200 || typeof event.data?.email_id !== "string" || event.data.email_id.length > 200 || typeof event.created_at !== "string" || !Number.isFinite(Date.parse(event.created_at))) return new Response("Invalid event", { status: 400 });
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error } = await db.rpc("record_deletion_test_delivery_event", { event_id_input: id, provider_id_input: event.data.email_id, event_type_input: event.type, event_time_input: event.created_at });
  return error ? new Response("Temporary error", { status: 503 }) : new Response("OK", { status: 200 });
}
