"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export async function deleteWhatsAppTestMessage(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") || "");
  const messageId = String(formData.get("message_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId) || !/^[1-9]\d{0,17}$/.test(messageId)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("delete_whatsapp_test_message", { target_workspace: workspaceId, target_message: messageId });
  redirect(`/workspace/${workspaceId}/conversations?status=${error ? "whatsapp_delete_error" : "whatsapp_deleted"}`);
}

export async function sendWhatsAppTestReply(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") || "");
  const messageId = String(formData.get("message_id") || "");
  const content = String(formData.get("reply") || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId) || !/^[1-9]\d{0,17}$/.test(messageId) || !content || content.length > 1000) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data: membership } = await supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", user.id).maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) redirect("/workspace");
  const fail = () => redirect(`/workspace/${workspaceId}/conversations?status=whatsapp_error`);
  const version = process.env.META_GRAPH_API_VERSION || "";
  if (process.env.YOKUBO_WHATSAPP_TEST_ENABLED !== "true" || process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://czviflglxvhbmmjdphbm.supabase.co" || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.META_WHATSAPP_ACCESS_TOKEN || !/^v\d{1,2}\.\d$/.test(version)) return fail();
  const db = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: original } = await db.from("whatsapp_test_messages").select("phone_number_id,sender,received_at,agent_id").eq("workspace_id", workspaceId).eq("id", messageId).eq("direction", "incoming").maybeSingle();
  if (!original || !/^\d{1,32}$/.test(original.phone_number_id) || !/^\d{1,32}$/.test(original.sender) || Date.now() - new Date(original.received_at).getTime() > 23 * 60 * 60 * 1000) return fail();
  const { data: connection } = await db.from("whatsapp_test_connections").select("phone_number_id").eq("phone_number_id", original.phone_number_id).eq("workspace_id", workspaceId).eq("agent_id", original.agent_id).eq("enabled", true).maybeSingle();
  if (!connection) return fail();
  let result: { messages?: { id?: string }[] };
  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${original.phone_number_id}/messages`, { method: "POST", headers: { "Authorization": `Bearer ${process.env.META_WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: original.sender, type: "text", text: { body: content } }), cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!response.ok) return fail();
    result = await response.json();
  } catch { return fail(); }
  const sentId = result.messages?.[0]?.id;
  if (!sentId) return fail();
  const { error } = await db.from("whatsapp_test_messages").insert({ meta_message_id: sentId, phone_number_id: original.phone_number_id, workspace_id: workspaceId, agent_id: original.agent_id, sender: original.sender, content, direction: "outgoing" });
  redirect(`/workspace/${workspaceId}/conversations?status=${error ? "whatsapp_sent_unsaved" : "whatsapp_sent"}`);
}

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

