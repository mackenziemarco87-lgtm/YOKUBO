import "server-only";
import { createClient } from "@supabase/supabase-js";
import { processGmailNotification } from "@/lib/gmail-worker.mjs";

export function productionDeletionEnabled() {
  return process.env.VERCEL_ENV === "production" && process.env.YOKUBO_PRODUCTION_NOTIFICATIONS_ENABLED === "true" && process.env.NEXT_PUBLIC_SUPABASE_URL === "https://pwyvmcjmzfynfcdplmqx.supabase.co";
}

export async function processProductionDeletionNotification() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!productionDeletionEnabled() || !url || !key) return { state: "not_configured" };
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const provider = process.env.YOKUBO_PRODUCTION_EMAIL_PROVIDER;
  if (provider !== "gmail") return { state: "not_configured" };
  return processGmailNotification({
    claim: async () => { const { data, error } = await db.rpc("claim_deletion_prod_gmail_notification"); if (error) throw new Error("Notification claim failed"); return data?.[0] ?? null; },
    finish: async (id, leaseToken, state, providerId, httpStatus) => { const { data, error } = await db.rpc("finish_deletion_prod_notification", { item_id: id, token: leaseToken, outcome: state, provider_message_id: providerId, http_status: httpStatus }); if (error) throw new Error("Notification result could not be saved"); return data === true; },
  });
}
