"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function clearConversation(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") || "");
  const conversationId = String(formData.get("conversation_id") || "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(conversationId)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("clear_sandbox_chat_conversation", { target_workspace: workspaceId, target_conversation: conversationId });
  redirect(`/workspace/${workspaceId}/conversations?status=${error ? "error" : "cleared"}`);
}

