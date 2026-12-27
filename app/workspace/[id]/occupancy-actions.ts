"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function updateRoomOccupancy(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const room = String(formData.get("room") || "").trim();
  const occupancy = String(formData.get("occupancy_status") || "");
  if (!room || room.length > 40 || !["vacant", "occupied", "unknown"].includes(occupancy)) redirect(path + "?occupancy=invalid#front-desk");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data, error } = await supabase.from("housekeeping_rooms")
    .update({ occupancy_status: occupancy === "unknown" ? null : occupancy })
    .eq("workspace_id", id).eq("room", room).select("room").maybeSingle();
  if (error || !data) redirect(path + "?occupancy=error#front-desk");
  revalidatePath(path);
  redirect(path + "?occupancy=saved#front-desk");
}
