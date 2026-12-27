"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function context(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!uuid.test(id)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  return { id, user, supabase, path: `/workspace/${id}` };
}
export async function addFeedback(formData: FormData) {
  const { id, user, supabase, path } = await context(formData);
  const feedback = String(formData.get("feedback") || "").trim();
  const room = String(formData.get("room") || "").trim();
  if (!feedback || feedback.length > 500 || room.length > 40) redirect(path + "?feedback=invalid#guest-experience");
  const { error } = await supabase.from("guest_feedback").insert({ workspace_id: id, feedback, room: room || null, created_by: user.id });
  if (error) redirect(path + "?feedback=error#guest-experience");
  revalidatePath(path); redirect(path + "?feedback=added#guest-experience");
}
export async function updateFeedback(formData: FormData) {
  const { id, supabase, path } = await context(formData);
  const feedbackId = String(formData.get("feedback_id") || "");
  const status = String(formData.get("status") || "");
  if (!uuid.test(feedbackId) || !["new","in_progress","resolved"].includes(status)) redirect(path + "?feedback=invalid#guest-experience");
  const { data, error } = await supabase.from("guest_feedback").update({ status }).eq("workspace_id", id).eq("id", feedbackId).select("id").maybeSingle();
  if (error || !data) redirect(path + "?feedback=error#guest-experience");
  revalidatePath(path); redirect(path + "?feedback=updated#guest-experience");
}
