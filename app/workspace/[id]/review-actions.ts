"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { googleReviewUrl } from "./review-link";
export async function saveReviewLink(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const link = googleReviewUrl(String(formData.get("review_url") || "").trim());
  if (!link) redirect(path + "?review=invalid#guest-experience");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("save_google_review_link", { target_workspace: id, link });
  if (error) redirect(path + "?review=error#guest-experience");
  revalidatePath(path); redirect(path + "?review=saved#guest-experience");
}
export async function removeReviewLink(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data, error } = await supabase.from("hotel_review_settings").delete().eq("workspace_id", id).select("workspace_id").maybeSingle();
  if (error || !data) redirect(path + "?review=error#guest-experience");
  revalidatePath(path); redirect(path + "?review=removed#guest-experience");
}
