"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveDailyFigures(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const date = String(formData.get("figure_date") || "");
  const occupied = String(formData.get("occupied_rooms") ?? "").trim();
  const arrivals = String(formData.get("arrivals") ?? "").trim();
  const departures = String(formData.get("departures") ?? "").trim();
  const validNumber = (value: string) => /^\d{1,6}$/.test(value) && Number(value) <= 100000;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !validNumber(occupied) || !validNumber(arrivals) || (departures !== "" && !validNumber(departures))) redirect(`${path}?figures=invalid#daily-figures`);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("save_hotel_daily_figures", {
    target_workspace_id: id, target_date: date, occupied: Number(occupied),
    arrival_count: Number(arrivals), departure_count: departures === "" ? null : Number(departures),
  });
  if (error) {
    if (error.message === "Add a total room count greater than zero in hotel details first.") redirect(`${path}?figures=rooms#daily-figures`);
    if (error.message === "Occupied rooms cannot exceed total rooms.") redirect(`${path}?figures=occupied#daily-figures`);
    redirect(`${path}?figures=error#daily-figures`);
  }
  revalidatePath(path);
  redirect(`${path}?figures=saved#daily-figures`);
}

