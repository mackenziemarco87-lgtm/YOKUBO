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

