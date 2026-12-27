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
  const { data: membership, error } = await supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle();
  if (error || !membership) redirect("/workspace");
  return { id, user, supabase, path: `/workspace/${id}${membership.role === "maintenance" ? "/maintenance" : ""}` };
}
export async function addMaintenance(formData: FormData) {
  const { id, user, supabase, path } = await context(formData);
  const title = String(formData.get("title") || "").trim();
  const room = String(formData.get("room") || "").trim();
  if (!title || title.length > 200 || room.length > 40) redirect(path + "?maintenance=invalid#maintenance");
  const { error } = await supabase.from("hotel_maintenance").insert({ workspace_id: id, title, room: room || null, created_by: user.id });
  if (error) redirect(path + "?maintenance=error#maintenance");
  revalidatePath(path);
  redirect(path + "?maintenance=added#maintenance");
}
export async function updateMaintenance(formData: FormData) {
  const { id, supabase, path } = await context(formData);
  const issue = String(formData.get("issue_id") || "");
  const status = String(formData.get("status") || "");
  if (!uuid.test(issue) || !["open", "in_progress", "resolved"].includes(status)) redirect(path + "?maintenance=invalid#maintenance");
  const { data, error } = await supabase.from("hotel_maintenance").update({ status }).eq("workspace_id", id).eq("id", issue).select("id").maybeSingle();
  if (error || !data) redirect(path + "?maintenance=error#maintenance");
  revalidatePath(path);
  redirect(path + "?maintenance=updated#maintenance");
}
