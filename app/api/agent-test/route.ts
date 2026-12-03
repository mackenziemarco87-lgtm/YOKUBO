import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  // Explicit opt-in; deploying this code alone never calls a billable service.
  const key = process.env.YOKUBO_TEST_GEMINI_KEY;
  if (process.env.YOKUBO_TEST_AI_ENABLED !== "true" || !key || process.env.VERCEL_ENV === "production") {
    return NextResponse.json({ error: "Real AI testing is not configured yet." }, { status: 503 });
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  try {
    if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: "Request not allowed." }, { status: 403 });
  } catch { return NextResponse.json({ error: "Request not allowed." }, { status: 403 }); }
  if (Number(request.headers.get("content-length") || 0) > 8192) return NextResponse.json({ error: "Message too long." }, { status: 413 });
  let body: unknown;
  try { const raw = await request.text(); if (raw.length > 8192) return NextResponse.json({ error: "Message too long." }, { status: 413 }); body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { agentId, message } = body as Record<string, unknown>;
  if (typeof agentId !== "string" || !uuid.test(agentId) || typeof message !== "string" || !message.trim() || message.length > 1000) {
    return NextResponse.json({ error: "Enter a message of up to 1,000 characters." }, { status: 400 });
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
  const { data: allowed, error: limitError } = await supabase.rpc("reserve_agent_test", { target_agent_id: agentId });
  if (limitError) return NextResponse.json({ error: "An active test subscription and workspace access are required." }, { status: 403 });
  if (!allowed) return NextResponse.json({ error: "Daily test limit reached. Try again tomorrow." }, { status: 429 });
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: `You are a test assistant. Follow the creator's instructions and use their business facts. Do not invent business details; say when information is missing. Do not claim to perform actions or access services you do not have.\nAgent name: ${agent.name}\nRole: ${agent.job}\nCreator instructions: ${agent.instructions}\nBusiness facts: ${agent.knowledge || "No business facts provided."}` }] }, contents: [{ role: "user", parts: [{ text: message.trim() }] }], generationConfig: { maxOutputTokens: 512 } }),
    });
    if (!response.ok) return NextResponse.json({ error: "AI service unavailable. Please try again later." }, { status: 502 });
    const result = await response.json();
    const reply = result.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("").trim();
    if (!reply) return NextResponse.json({ error: "The AI service returned no answer. Try another question." }, { status: 502 });
    return NextResponse.json({ reply }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "AI service unavailable. Please try again later." }, { status: 502 }); }
}

