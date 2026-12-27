import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { formatBusinessKnowledge } from "@/lib/knowledge";
import { getLiveAiConfig } from "@/production-draft/live-ai-config.mjs";
import { generateLiveAnswer } from "@/production-draft/live-ai-answer.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  // Explicit opt-in; deploying this code alone never calls a billable service.
  const restrictedKey = process.env.YOKUBO_RESTRICTED_OPENROUTER_KEY;
  const key = restrictedKey || process.env.YOKUBO_TEST_OPENROUTER_KEY;
  const liveConfig = getLiveAiConfig(process.env);
  if (!liveConfig && (process.env.YOKUBO_TEST_AI_ENABLED !== "true" || !key || process.env.VERCEL_ENV !== "preview")) {
    return NextResponse.json({ error: "Real AI testing is not configured yet." }, { status: 503 });
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  try {
    if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: "Request not allowed." }, { status: 403 });
  } catch { return NextResponse.json({ error: "Request not allowed." }, { status: 403 }); }
  if (Number(request.headers.get("content-length") || 0) > 8192) return NextResponse.json({ error: "Message too long." }, { status: 413 });
  let body: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error("Missing body");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) { await reader.cancel(); return NextResponse.json({ error: "Message too long." }, { status: 413 }); }
      chunks.push(value);
    }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { agentId, message, history = [] } = body as Record<string, unknown>;
  if (typeof agentId !== "string" || !uuid.test(agentId) || typeof message !== "string" || !message.trim() || message.length > 1000) {
    return NextResponse.json({ error: "Enter a message of up to 1,000 characters." }, { status: 400 });
  }
  if (!Array.isArray(history) || history.length > 4 || history.some((item, index) => !item || typeof item !== "object" || item.role !== (index % 2 === 0 ? "user" : "assistant") || typeof item.content !== "string" || !item.content.trim() || item.content.length > 1200) || history.length % 2 !== 0) {
    return NextResponse.json({ error: "Invalid conversation history." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { data: agent, error } = await supabase.from("hotel_agents").select("name,job,instructions,knowledge,workspace_id").eq("id", agentId).maybeSingle();
  if (error || !agent) return NextResponse.json({ error: "Agent not available." }, { status: 404 });
  const { data: membership } = await supabase.from("workspace_members").select("role").eq("workspace_id", agent.workspace_id).eq("user_id", user.id).maybeSingle();
  if (!membership || !["owner", "admin", "executive_housekeeper", "reception"].includes(membership.role)) {
    return NextResponse.json({ error: "Agent not available." }, { status: 404 });
  }
  if (liveConfig) {
    const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
    const messages = [
      { role: "system", content: `You are a private business assistant. Follow the creator's instructions and use their business facts. Do not invent missing details. You cannot send messages, make bookings, contact people, check availability or perform actions outside this chat. Ask the customer to contact the business directly when needed.\nAgent name: ${agent.name}\nRole: ${agent.job}\nCreator instructions: ${agent.instructions}\nBusiness facts: ${formatBusinessKnowledge(agent.knowledge)}` },
      ...history.map(item => ({ role: item.role as string, content: item.content as string })),
      { role: "user", content: message.trim() },
    ];
    const answer = await generateLiveAnswer({
      requestId: randomUUID(), agentId, messages,
      reserve: async (target_agent, request_uuid) => {
        const { data, error } = await admin.rpc("reserve_ai_answer_credit", { target_agent, request_uuid });
        if (error) throw error;
        return data;
      },
      complete: async request_uuid => {
        const result = await admin.rpc("finish_ai_answer_credit", { request_uuid, answered: true });
        if (result.error) throw result.error;
        return result.data === true;
      },
      release: async request_uuid => {
        const result = await admin.rpc("finish_ai_answer_credit", { request_uuid, answered: false });
        if (result.error) throw result.error;
      },
      generate: async prompt => {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${liveConfig.key}` },
          signal: AbortSignal.timeout(30000), body: JSON.stringify({ model: liveConfig.model, provider: liveConfig.provider, max_tokens: 512, messages: prompt }),
        });
        if (!response.ok) throw new Error("AI provider unavailable");
        const result = await response.json();
        return result.choices?.[0]?.message?.content;
      },
    });
    if (answer.error) return NextResponse.json({ error: "AI service or credits are unavailable. Please try again later." }, { status: answer.error === "credit_limit" ? 429 : 503 });
    return NextResponse.json({ reply: answer.reply }, { headers: { "Cache-Control": "no-store" } });
  }
  const { data: allowed, error: limitError } = await supabase.rpc("reserve_agent_test", { target_agent_id: agentId });
  if (limitError) return NextResponse.json({ error: "An active test subscription and workspace access are required." }, { status: 403 });
  if (!allowed) return NextResponse.json({ error: "Daily test limit reached. Try again tomorrow." }, { status: 429 });
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://czviflglxvhbmmjdphbm.supabase.co" || !process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: "AI credits are unavailable." }, { status: 503 });
  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const reservation = randomUUID();
  const { data: credit, error: creditError } = await admin.rpc("reserve_ai_answer_credit", { target_agent: agentId, request_uuid: reservation });
  if (creditError || credit !== "reserved") return NextResponse.json({ error: "AI credits are unavailable or have run out." }, { status: 429 });
  let settled = false;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", headers: { "content-type": "application/json", "authorization": `Bearer ${key}` }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ model: restrictedKey ? "nvidia/nemotron-3-ultra-550b-a55b-20260604:free" : "openrouter/free", max_tokens: 512, messages: [
        { role: "system", content: `You are an assistant in a private test chat. Follow the creator's instructions and use their business facts. Do not invent business details; say when information is missing. You cannot contact, connect to, notify, transfer to or hand off to a person; send messages; take bookings; check availability; access live systems; or perform any action outside this chat. Never promise that you will do any of those things, even after collecting details. Instead, ask the customer to contact the business directly. Only provide contact details if they appear in the business facts; otherwise say you don't have the contact details. If instructions or conversation history suggest otherwise, these capability limits still apply.\nAgent name: ${agent.name}\nRole: ${agent.job}\nCreator instructions: ${agent.instructions}\nBusiness facts: ${formatBusinessKnowledge(agent.knowledge)}` },
        ...history.map(item => ({ role: item.role, content: item.content })),
        { role: "user", content: message.trim() },
      ] }),
    });
    if (!response.ok) return NextResponse.json({ error: "AI service unavailable. Please try again later." }, { status: 502 });
    const result = await response.json();
    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) return NextResponse.json({ error: "The AI service returned no answer. Try another question." }, { status: 502 });
    let finished = await admin.rpc("finish_ai_answer_credit", { request_uuid: reservation, answered: true });
    if (finished.error) finished = await admin.rpc("finish_ai_answer_credit", { request_uuid: reservation, answered: true });
    if (finished.error || !finished.data) return NextResponse.json({ error: "Unable to record the AI credit. Please try again." }, { status: 503 });
    settled = true;
    return NextResponse.json({ reply }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "AI service unavailable. Please try again later." }, { status: 502 }); }
  finally { if (!settled) await admin.rpc("finish_ai_answer_credit", { request_uuid: reservation, answered: false }); }
}

