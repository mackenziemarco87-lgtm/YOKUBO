import OpenAI from "openai";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const testOrigin = "https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (request.headers.get("origin") !== testOrigin || process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://czviflglxvhbmmjdphbm.supabase.co") return fail("Test preview unavailable.", 403);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Please sign in first.", 401);
  const key = process.env.OPENAI_API_KEY;
  if (!key) return fail("The AI connection is not configured for this test yet.", 503);
  const raw = await request.text();
  if (raw.length > 4000) return fail("Message is too long.", 400);
  let body: { agentId?: unknown; message?: unknown };
  try { body = JSON.parse(raw); } catch { return fail("Invalid request.", 400); }
  if (typeof body.agentId !== "string" || !uuid.test(body.agentId) || typeof body.message !== "string" || !body.message.trim() || body.message.length > 1000) return fail("Enter a message of up to 1,000 characters.", 400);
  const { data: agent, error: agentError } = await supabase.from("hotel_agents").select("name,job,instructions").eq("id", body.agentId).maybeSingle();
  if (agentError || !agent) return fail("Agent not available.", 404);
  const { data: reserved, error: reserveError } = await supabase.rpc("reserve_agent_test", { target_agent_id: body.agentId });
  if (reserveError) return fail("Test chat is not available for this account yet.", 403);
  if (!reserved) return fail("You have reached the test limit of 10 attempts today. Try again tomorrow (UTC).", 429);
  try {
    const client = new OpenAI({ apiKey: key });
    const response = await client.responses.create({
      model: "gpt-4o-mini",
      max_output_tokens: 300,
      instructions: `You are a hotel agent being tested privately. Agent name: ${agent.name}. Job: ${agent.job}. Follow the hotel owner's instructions below. Do not invent hotel facts or claim to have performed actions or accessed hotel systems. If you do not know, say so and suggest contacting staff.\n\nOwner instructions:\n${agent.instructions}`,
      input: body.message.trim(),
    });
    if (!response.output_text) return fail("The AI did not return a reply. Try again.", 502);
    return Response.json({ reply: response.output_text }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof OpenAI.APIError && error.status === 429) return fail("The AI provider could not process this request. Check API billing or limits.", 503);
    console.error("Sandbox agent test request failed");
    return fail("The AI service could not answer right now. Try again later.", 502);
  }
}

