"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function context(formData: FormData) {
  const id=String(formData.get("workspace_id") || "");
  if (!uuid.test(id)) redirect("/workspace");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const {data:membership}=await supabase.from("workspace_members").select("role").eq("workspace_id",id).eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/workspace");
  const path=`/workspace/${id}${membership.role === "maintenance" ? "/maintenance" : ""}`;
  return {id,supabase,path};
}
export async function saveTeammateName(formData: FormData) {
  const {id,supabase,path}=await context(formData);
  const target=String(formData.get("user_id") || "");
  const name=String(formData.get("display_name") || "").trim();
  if (!uuid.test(target) || !name || name.length>80) redirect(path+"?team=name-error#team");
  const {error}=await supabase.rpc("set_workspace_member_name",{target_workspace:id,target_user:target,new_name:name});
  if (error) redirect(path+"?team=name-error#team");
  revalidatePath(path); redirect(path+"?team=name-saved#team");
}
export async function sendTeamMessage(formData: FormData) {
  const {id,supabase,path}=await context(formData);
  const target=String(formData.get("recipient") || "");
  const body=String(formData.get("body") || "").trim();
  if (!uuid.test(target) || !body || body.length>1000) redirect(path+"?message=invalid#team-messages");
  const {error}=await supabase.rpc("send_workspace_message",{target_workspace:id,target_user:target,message_body:body});
  if (error) redirect(path+"?message=error#team-messages");
  revalidatePath(path); redirect(path+"?message=sent#team-messages");
}
