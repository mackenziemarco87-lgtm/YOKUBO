"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveRoomStatus(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const room = String(formData.get("room") || "").trim();
  const status = String(formData.get("status") || "");
  if (!room || room.length > 40 || !["needs_cleaning", "in_progress", "clean"].includes(status)) redirect(path + "?housekeeping=invalid#housekeeping");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("save_housekeeping_room", {
    target_workspace: id, room_name: room, cleaning_status: status,
  });
  if (error) redirect(path + "?housekeeping=error#housekeeping");
  revalidatePath(path);
  redirect(path + "?housekeeping=saved#housekeeping");
}
