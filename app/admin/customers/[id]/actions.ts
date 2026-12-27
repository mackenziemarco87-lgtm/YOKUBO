"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function saveNote(formData: FormData) {
  const id = String(formData.get("customer_id") ?? "");
  const note = String(formData.get("note") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || note.length > 4000) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_test_customer_note", { target_customer: id, note_text: note });
  revalidatePath(`/admin/customers/${id}`);
  redirect(`/admin/customers/${id}?note=${error ? "error" : "saved"}`);
}
