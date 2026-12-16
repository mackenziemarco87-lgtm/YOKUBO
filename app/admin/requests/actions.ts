"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
export async function updateRequest(form: FormData) {
  const id = String(form.get("id") ?? ""); const status = String(form.get("status") ?? "");
  if (!/^[1-9][0-9]{0,15}$/.test(id) || !["new","in_progress","resolved"].includes(status)) redirect("/admin/requests?result=error");
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { error } = await db.rpc("admin_update_platform_test_request", { request_id: id, request_status: status });
  redirect(`/admin/requests?result=${error ? "error" : "saved"}`);
}

export async function updateDeletionRequest(form: FormData) {
  const id = String(form.get("id") ?? ""); const status = String(form.get("status") ?? "");
  if (!/^[1-9][0-9]{0,15}$/.test(id) || !["new", "verification", "review", "completed", "closed"].includes(status)) redirect("/admin/requests?result=error");
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { error } = await db.rpc("admin_update_deletion_test_request", { request_id: id, request_status: status });
  redirect(`/admin/requests?result=${error ? "error" : "saved"}`);
}
