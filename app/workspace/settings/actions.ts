"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { processSandboxDeletionNotification } from "@/lib/deletion-notification-server";
import { sendDeletionTestNotification } from "@/lib/deletion-notification.mjs";
import { productionDeletionEnabled, processProductionDeletionNotification } from "@/lib/deletion-production-server";

export async function updateDisplayName(formData: FormData) {
  const name = String(formData.get("displayName") ?? "").trim();
  if (name.length < 1 || name.length > 80) redirect("/workspace/settings?result=invalid");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/sign-in");
  const { error } = await supabase.auth.updateUser({ data: { display_name: name } });
  redirect(error ? "/workspace/settings?result=error" : "/workspace/settings?result=saved");
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  redirect(error ? "/workspace/settings?result=signout_error" : "/sign-in");
}

export async function requestAccountDeletion() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/sign-in");
  if (process.env.VERCEL_ENV === "production") {
    if (!productionDeletionEnabled()) redirect("/workspace/settings?result=deletion_request_error");
    const { error } = await supabase.rpc("submit_deletion_queued_prod_request");
    if (!error) { try { await processProductionDeletionNotification(); } catch { console.error("Deletion notification processing failed; request remains queued."); } }
    redirect(`/workspace/settings?result=${error ? "deletion_request_error" : "deletion_requested"}`);
  }
  const { error } = await supabase.rpc(process.env.YOKUBO_TEST_QUEUE_ENABLED === "true" ? "submit_deletion_queued_test_request" : "submit_deletion_test_request");
  if (!error && process.env.YOKUBO_TEST_QUEUE_ENABLED === "true") {
    try { await processSandboxDeletionNotification(); }
    catch { console.error("Test deletion notification processing failed; request remains in the inbox."); }
  } else if (!error && process.env.VERCEL_ENV === "preview") {
    const sent = await sendDeletionTestNotification();
    if (!sent) console.error("Test deletion notification could not be sent; request remains in the admin inbox.");
  }
  redirect(`/workspace/settings?result=${error ? "deletion_request_error" : "deletion_requested"}`);
}
