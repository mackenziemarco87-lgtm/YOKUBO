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
export async function addMovement(formData: FormData) {
  const { id, user, supabase, path } = await context(formData);
  const room = String(formData.get("room") || "").trim();
  const date = String(formData.get("movement_date") || "");
  const type = String(formData.get("movement_type") || "");
  if (!room || room.length > 40 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !["arrival", "departure"].includes(type)) redirect(path + "?frontdesk=invalid#front-desk");
  const { error } = await supabase.from("front_desk_movements").insert({ workspace_id: id, room, movement_date: date, movement_type: type, created_by: user.id });
  if (error) redirect(path + "?frontdesk=error#front-desk");
  revalidatePath(path);
  redirect(path + "?frontdesk=added#front-desk");
}
export async function updateMovement(formData: FormData) {
  const { id, supabase, path } = await context(formData);
  const movementId = String(formData.get("movement_id") || "");
  const status = String(formData.get("status") || "");
  if (!uuid.test(movementId) || !["expected", "completed"].includes(status)) redirect(path + "?frontdesk=invalid#front-desk");
  const { error } = await supabase.rpc("update_front_desk_status", {
    target_workspace: id, target_movement: movementId, new_status: status,
  });
  if (error?.message === "Add this room in housekeeping before completing check-in") redirect(path + "?frontdesk=room#front-desk");
  if (error) redirect(path + "?frontdesk=error#front-desk");
  revalidatePath(path);
  redirect(path + "?frontdesk=updated#front-desk");
}
