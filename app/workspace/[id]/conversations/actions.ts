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

export async function setFollowUp(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") || "");
  const conversationId = String(formData.get("conversation_id") || "");
  const next = String(formData.get("followup") || "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(conversationId) || !["true", "false"].includes(next)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("set_sandbox_conversation_followup", { target_workspace: workspaceId, target_conversation: conversationId, followup: next === "true" });
  redirect(`/workspace/${workspaceId}/conversations?status=${error ? "followup_error" : "followup_saved"}`);
}

export async function saveConversationNote(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") || "");
  const conversationId = String(formData.get("conversation_id") || "");
  const note = String(formData.get("note") || "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(conversationId) || note.length > 1000) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("set_sandbox_conversation_note", { target_workspace: workspaceId, target_conversation: conversationId, note_text: note });
  redirect(`/workspace/${workspaceId}/conversations?status=${error ? "note_error" : "note_saved"}`);
}

export async function sendSandboxReply(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") || "");
  const conversationId = String(formData.get("conversation_id") || "");
  const reply = String(formData.get("reply") || "").trim();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(conversationId) || !reply || reply.length > 1000) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("send_sandbox_staff_reply", { target_workspace: workspaceId, target_conversation: conversationId, reply_text: reply });
  redirect(`/workspace/${workspaceId}/conversations?status=${error ? "reply_error" : "reply_saved"}`);
}

