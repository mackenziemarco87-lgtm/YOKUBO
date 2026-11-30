"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function setAssignment(formData: FormData, clear: boolean) {
  const id=String(formData.get("workspace_id") || "");
  if (!uuid.test(id)) redirect("/workspace");
  const path=`/workspace/${id}`;
  const kind=String(formData.get("task_type") || "");
  const key=String(formData.get("task_key") || "");
  const assignee=String(formData.get("assignee") || "");
  const local=String(formData.get("due_local") || "");
  const due=String(formData.get("due_at_utc") || "");
  const validDue=!local && !due || !!local && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(due) && !Number.isNaN(Date.parse(due));
  if (!["request","housekeeping","maintenance"].includes(kind) || !key || key.length>40 || (!clear && (!uuid.test(assignee) || !validDue))) redirect(path+"?assignment=invalid#tasks");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const {error}=await supabase.rpc("set_task_assignment_with_due",{target_workspace:id,task_kind:kind,task_id:key,target_user:clear ? null : assignee,target_due_at:clear || !due ? null : due});
  if (error) redirect(path+"?assignment=error#tasks");
  revalidatePath(path); redirect(path+(clear ? "?assignment=cleared#tasks" : "?assignment=saved#tasks"));
}
export async function assignTask(formData:FormData) { return setAssignment(formData,false); }
export async function clearTaskAssignment(formData:FormData) { return setAssignment(formData,true); }
export async function markTaskNotificationRead(formData:FormData) {
  const id=String(formData.get("workspace_id") || "");
  const notification=String(formData.get("notification_id") || "");
  if (!uuid.test(id) || !uuid.test(notification)) redirect("/workspace");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const {data:membership}=await supabase.from("workspace_members").select("role").eq("workspace_id",id).eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/workspace");
  const path=`/workspace/${id}${membership.role==="maintenance" ? "/maintenance" : ""}`;
  const {data,error}=await supabase.from("task_notifications").update({read_at:new Date().toISOString()}).eq("workspace_id",id).eq("id",notification).eq("recipient_id",user.id).select("id").maybeSingle();
  if (error || !data) redirect(path+"?notification=error#task-notifications");
  revalidatePath(path); redirect(path+"?notification=read#task-notifications");
}
