"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function inviteTeammate(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!uuid.test(id)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const role = String(formData.get("role") || "");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["admin", "member", "maintenance", "executive_housekeeper", "reception"].includes(role)) redirect(path + "?team=invalid#team");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("invite_workspace_member", { target_workspace: id, target_email: email, target_role: role });
  if (error?.code === "23505") redirect(path + "?team=duplicate#team");
  if ((error?.message === "Your free trial team limit has been reached." || error?.message === "Your plan team limit has been reached")) redirect(path + "?team=limit#team");
  if (error) redirect(path + "?team=error#team");
  revalidatePath(path); redirect(path + "?team=invited#team");
}
export async function revokeInvitation(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  const invitation = String(formData.get("invitation_id") || "");
  if (!uuid.test(id) || !uuid.test(invitation)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("revoke_workspace_invitation", { invitation_id: invitation });
  if (error) redirect(path + "?team=error#team");
  revalidatePath(path); redirect(path + "?team=revoked#team");
}
export async function acceptInvitation(formData: FormData) {
  const invitation = String(formData.get("invitation_id") || "");
  if (!uuid.test(invitation)) redirect("/workspace?invitation=error");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data, error } = await supabase.rpc("accept_workspace_invitation", { invitation_id: invitation });
  if ((error?.message === "Your free trial team limit has been reached." || error?.message === "Your plan team limit has been reached")) redirect("/workspace?invitation=limit");
  if (error || typeof data !== "string" || !uuid.test(data)) redirect("/workspace?invitation=error");
  revalidatePath("/workspace"); redirect(`/workspace/${data}?team=joined#team`);
}
export async function removeTeammate(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  const teammate = String(formData.get("user_id") || "");
  if (!uuid.test(id) || !uuid.test(teammate)) redirect("/workspace");
  const path = `/workspace/${id}`;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("remove_workspace_member", { target_workspace: id, target_user: teammate });
  if (error) redirect(path + "?team=error#team");
  revalidatePath(path); redirect(path + "?team=removed#team");
}

