"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
export async function joinAffiliates() {
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { error } = await db.rpc("join_test_affiliates"); redirect(`/workspace/affiliates?result=${error ? "error" : "joined"}`);
}
export async function claimReferral(form: FormData) {
  const code = String(form.get("code") ?? "").trim();
  if (!/^[0-9a-f]{32}$/i.test(code)) redirect("/workspace/affiliates?result=invalid");
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { error } = await db.rpc("claim_test_referral", { referral_code: code }); redirect(`/workspace/affiliates?result=${error ? "invalid" : "claimed"}`);
}
