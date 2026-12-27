"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLiveAiConfig } from "@/production-draft/live-ai-config.mjs";

export async function createAgent(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("create_hotel_agent", {
    target_workspace_id: id,
    agent_name: String(formData.get("name") || "").trim(),
    agent_job: String(formData.get("job") || "").trim(),
    agent_instructions: String(formData.get("instructions") || "").trim(),
  });
  if (error) {
    if (error.message === "Your agent limit has been reached.") redirect(`/workspace/${id}/agents?status=limit`);
    if (["An active sandbox trial or subscription is required.", "An active subscription is required."].includes(error.message)) redirect(`/workspace/${id}/agents?status=plan`);
    redirect(`/workspace/${id}/agents?status=error`);
  }
  redirect(`/workspace/${id}/agents?status=created`);
}

export async function updateAgent(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  const agentId = String(formData.get("agent_id") || "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(id) || !uuid.test(agentId)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("update_hotel_agent", {
    target_workspace_id: id, target_agent_id: agentId,
    agent_name: String(formData.get("name") || "").trim(),
    agent_job: String(formData.get("job") || "").trim(),
    agent_instructions: String(formData.get("instructions") || "").trim(),
  });
  redirect(`/workspace/${id}/agents?status=${error ? "error" : "updated"}`);
}

export async function updateAgentKnowledge(formData: FormData) {
  const id = String(formData.get("workspace_id") || "");
  const agentId = String(formData.get("agent_id") || "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(id) || !uuid.test(agentId)) redirect("/workspace");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { error } = await supabase.rpc("update_agent_knowledge", {
    target_workspace_id: id, target_agent_id: agentId,
    agent_knowledge: String(formData.get("knowledge") || ""),
  });
  redirect(`/workspace/${id}/agents?status=${error ? "error" : "knowledge"}`);
}

export async function saveWebsiteSettings(workspaceId: string, agentId: string, businessName: string, greeting: string, color: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(agentId) || typeof businessName !== "string" || typeof greeting !== "string" || typeof color !== "string") return { error: "Please check your settings." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { error } = await supabase.rpc("update_agent_website_settings", { target_workspace_id: workspaceId, target_agent_id: agentId, business_name: businessName, greeting, color });
  return error ? { error: "Could not save your settings. Check the fields and try again." } : { success: true };
}

export async function saveWebsiteOrigin(workspaceId: string, agentId: string, value: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(agentId) || typeof value !== "string") return { error: "Please check the website address." };
  let origin: string | null = null;
  if (value.trim()) {
    try { const url = new URL(value.trim()); if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) throw new Error(); origin = url.origin; }
    catch { return { error: "Enter a website address such as https://example.com, without a page path." }; }
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { error } = await supabase.rpc("update_agent_website_origin", { target_workspace_id: workspaceId, target_agent_id: agentId, site_origin: origin });
  return error ? { error: "Could not save this website address. Check it and try again." } : { success: true };
}

export async function manageWebsiteChat(workspaceId: string, agentId: string, enabled: boolean) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(agentId) || typeof enabled !== "boolean") return { error: "Invalid request." };
  if (!websiteSandboxBase()) return { error: "Website installation is not enabled yet." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { data, error } = await supabase.rpc("manage_website_chat_sandbox", { target_workspace_id: workspaceId, target_agent_id: agentId, turn_on: enabled });
  if (error || !Array.isArray(data) || !data[0] || !uuid.test(data[0].public_id)) return { error: "Could not update website chat. Check that you saved a website address." };
  return { publicId: data[0].public_id as string, enabled: data[0].enabled as boolean };
}

export async function manageLiveWebsiteChat(workspaceId: string, agentId: string, enabled: boolean) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(agentId) || typeof enabled !== 'boolean') return {error:'Invalid request.'};
  if (!getLiveAiConfig(process.env) || process.env.YOKUBO_LIVE_WEBSITE_CHAT_ENABLED !== 'true') return {error:'Website chat is not available yet.'};
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser(); if(!user) return {error:'Please sign in again.'};
  const {data:agent}=await supabase.from('hotel_agents').select('id').eq('workspace_id',workspaceId).eq('id',agentId).maybeSingle();
  if(!agent) return {error:'Agent unavailable.'};
  const {data,error}=await supabase.rpc('set_live_website_chat',{target_agent:agentId,enable_chat:enabled});
  if(error || typeof data!=='string' || !uuid.test(data)) return {error:'Could not update chat. Check your website address and subscription.'};
  return {publicId:data as string,enabled};
}

export async function getWebsiteChatStatus(workspaceId: string, agentId: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(workspaceId) || !uuid.test(agentId)) return { error: "Invalid request." };
  const baseUrl = websiteSandboxBase();
  if (!baseUrl) return { error: "Website installation is not enabled yet." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { data, error } = await supabase.rpc("website_chat_sandbox_status", { target_workspace_id: workspaceId });
  if (error || !Array.isArray(data)) return { error: "Could not load website chat status." };
  const item = data.find((entry: { agent_id: string }) => entry.agent_id === agentId);
  return item && uuid.test(item.public_id) ? { publicId: item.public_id as string, enabled: item.enabled as boolean, baseUrl } : { enabled: false, baseUrl };
}

export async function checkWebsiteChatConnection(workspaceId: string, agentId: string) {
  const status = await getWebsiteChatStatus(workspaceId, agentId);
  if (status.error) return { error: status.error };
  if (!status.enabled || !status.publicId) return { error: "Enable sandbox chat first." };
  const supabase = await createClient();
  const { data: agent, error } = await supabase.from("hotel_agents").select("website_origin").eq("workspace_id", workspaceId).eq("id", agentId).maybeSingle();
  if (error || !agent?.website_origin) return { error: "Save a website address first." };
  try {
    const url = new URL("https://yokubo-sandbox-chat-gateway.vercel.app/api/website-chat");
    url.searchParams.set("id", status.publicId);
    const response = await fetch(url, { headers: { Origin: agent.website_origin }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!response.ok || response.headers.get("access-control-allow-origin") !== agent.website_origin) return { error: "The service could not verify this address. Check the saved address and sandbox settings." };
    return { success: true };
  } catch { return { error: "The test service could not be reached. Try again shortly." }; }
}

function websiteSandboxBase(): string | null {
  if (process.env.VERCEL_ENV !== "preview" || process.env.YOKUBO_WEBSITE_CHAT_ENABLED !== "true" || !process.env.YOKUBO_TEST_OPENROUTER_KEY || (process.env.YOKUBO_WEBSITE_RATE_SALT?.length || 0) < 32 || process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://czviflglxvhbmmjdphbm.supabase.co" || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try { const url = new URL(process.env.YOKUBO_WEBSITE_CHAT_PUBLIC_BASE_URL || ""); return url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash ? url.origin : null; }
  catch { return null; }
}

