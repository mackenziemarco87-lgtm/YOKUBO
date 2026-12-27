"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { productionDeletionEnabled, processProductionDeletionNotification } from "@/lib/deletion-production-server";

export async function submitDeletionRequest() {
  if (!productionDeletionEnabled()) redirect("/account/deletion?result=unavailable");
  const db = await createClient();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) redirect("/account/deletion?result=sign_in");
  const { error } = await db.rpc("submit_deletion_queued_prod_request");
  if (error) redirect("/account/deletion?result=error");
  try { await processProductionDeletionNotification(); }
  catch { console.error("Deletion notification processing failed; request remains queued."); }
  redirect("/account/deletion?result=submitted");
}
