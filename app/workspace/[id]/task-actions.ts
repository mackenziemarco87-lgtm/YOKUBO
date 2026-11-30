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
  if (!["request","housekeeping","maintenance"].includes(kind) || !key || key.length>40 || (!clear && !uuid.test(assignee))) redirect(path+"?assignment=invalid#tasks");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const {error}=await supabase.rpc("set_task_assignment",{target_workspace:id,task_kind:kind,task_id:key,target_user:clear ? null : assignee});
  if (error) redirect(path+"?assignment=error#tasks");
  revalidatePath(path); redirect(path+(clear ? "?assignment=cleared#tasks" : "?assignment=saved#tasks"));
}
export async function assignTask(formData:FormData) { return setAssignment(formData,false); }
export async function clearTaskAssignment(formData:FormData) { return setAssignment(formData,true); }
