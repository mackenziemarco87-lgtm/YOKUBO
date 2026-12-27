"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { processSandboxDeletionNotification } from "@/lib/deletion-notification-server";
import { productionDeletionEnabled, processProductionDeletionNotification } from "@/lib/deletion-production-server";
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
  if (process.env.VERCEL_ENV === "production" && !productionDeletionEnabled()) redirect("/admin/requests?result=error");
  const { error } = await db.rpc(process.env.VERCEL_ENV === "production" ? "admin_update_deletion_prod_request" : "admin_update_deletion_test_request", { request_id: id, request_status: status });
  redirect(`/admin/requests?result=${error ? "error" : "saved"}`);
}

export async function retryDeletionNotifications() {
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  if (process.env.VERCEL_ENV === "production" && !productionDeletionEnabled()) redirect("/admin/requests?result=error");
  const { error } = await db.rpc(process.env.VERCEL_ENV === "production" ? "admin_deletion_prod_notification_status" : "admin_deletion_test_notification_status");
  if (error) redirect("/admin/requests?result=error");
  let state = "error";
  try { state = (await (process.env.VERCEL_ENV === "production" ? processProductionDeletionNotification() : processSandboxDeletionNotification())).state; } catch { state = "error"; }
  redirect(`/admin/requests?result=${encodeURIComponent(state === "accepted" ? "notification_accepted" : state === "idle" ? "notification_idle" : "error")}`);
}
