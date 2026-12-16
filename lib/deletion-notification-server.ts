import "server-only";
import { createClient } from "@supabase/supabase-js";
import { processOneDeletionNotification } from "./deletion-notification-worker.mjs";

export async function processSandboxDeletionNotification() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.VERCEL_ENV !== "preview" || process.env.YOKUBO_TEST_QUEUE_ENABLED !== "true" || url !== "https://czviflglxvhbmmjdphbm.supabase.co" || !key) return { state: "not_configured" };
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return processOneDeletionNotification({
    claim: async () => {
      const { data, error } = await db.rpc("claim_deletion_test_notification");
      if (error) throw new Error("Notification claim failed");
      return data?.[0] ?? null;
    },
    finish: async (id, leaseToken, state, providerId, httpStatus) => {
      const { data, error } = await db.rpc("finish_deletion_test_notification", { item_id: id, token: leaseToken, outcome: state, provider_message_id: providerId, http_status: httpStatus });
      if (error) throw new Error("Notification result could not be saved");
      return data === true;
    },
  });
}
