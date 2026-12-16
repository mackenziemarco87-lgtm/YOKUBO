"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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
  const { error } = await supabase.rpc("submit_deletion_test_request");
  redirect(`/workspace/settings?result=${error ? "deletion_request_error" : "deletion_requested"}`);
}
