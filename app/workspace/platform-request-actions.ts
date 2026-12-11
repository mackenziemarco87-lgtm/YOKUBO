"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function submitPlatformRequest(form: FormData) {
  const kind = String(form.get("kind") ?? "");
  if (!["support", "feedback", "affiliate"].includes(kind)) return;
  const subject = String(form.get("subject") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const path = `/workspace/${kind === "affiliate" ? "affiliates" : kind}`;
  if (!subject || subject.length > 120 || !body || body.length > 4000) redirect(`${path}?result=invalid`);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("submit_platform_test_request", { request_kind: kind, request_subject: subject, request_body: body });
  redirect(`${path}?result=${error ? "error" : "sent"}`);
}
