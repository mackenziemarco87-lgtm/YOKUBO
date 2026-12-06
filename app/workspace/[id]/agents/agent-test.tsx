"use client";
import { useState } from "react";
import { WebsitePreview } from "./website-preview";
import Link from "next/link";
import "./agent-test-guide.css";

function sampleReply(question: string): string {
  const text = question.toLocaleLowerCase();
  if (/price|cost|pricing|precio/.test(text)) return "Sample reply: Please contact the business for current prices. This prepared demo doesn't know the actual prices.";
  if (/hours|open|schedule|horario/.test(text)) return "Sample reply: Please contact the business for its opening hours. This prepared demo doesn't know the actual schedule.";
  if (/book|reserve|booking|reserva/.test(text)) return "Sample reply: Please contact the business directly to make a booking. This demo can't make reservations.";
  return "Sample reply: Thank you for your question. Please contact the business for accurate information. This free demo uses prepared answers and can't understand every question.";
}

export function AgentTest({ agentId, agentName, workspaceId, editable, websiteSettings, mode }: { agentId: string; agentName: string; workspaceId: string; editable: boolean; websiteSettings: { businessName: string; greeting: string; color: string; origin: string | null }; mode?: "ai" | "website" | "demo" }) {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [aiMessage, setAiMessage] = useState("");
  const [conversation, setConversation] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [aiError, setAiError] = useState("");
  const [loading, setLoading] = useState(false);
  async function testAi(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !aiMessage.trim()) return;
    const question = aiMessage.trim();
    setLoading(true); setAiError("");
    try {
      const history = conversation.slice(-4).map(item => ({ ...item, content: item.content.slice(0, 1200) }));
      const response = await fetch("/api/agent-test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agentId, message: question, history }) });
      const result = await response.json();
      if (!response.ok) setAiError(result.error || "Unable to test the agent.");
      else { setConversation(previous => [...previous, { role: "user", content: question }, { role: "assistant", content: result.reply }]); setAiMessage(""); }
    } catch { setAiError("Unable to reach the test service. Please try again."); }
    finally { setLoading(false); }
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim()) setReply(sampleReply(message));
  }
  return <>{(!mode || mode === "ai") && <details open={mode === "ai" || undefined} className="agent-test agent-action-ai"><summary>Test with AI</summary>
    <p>Your test conversation uses this agent’s instructions and business information. Each successful AI answer uses one credit; failed requests do not. The sandbox allows up to 10 private test attempts per person per day. The last two exchanges are sent to the AI provider for context. Messages aren’t saved and disappear when you refresh. Use sample information.</p>
    <section className="agent-test-guide" aria-labelledby={`test-guide-${agentId}`}><p className="agent-test-guide-kicker">TRY A CUSTOMER QUESTION</p><h3 id={`test-guide-${agentId}`}>Put your agent to the test</h3><p>Choose a question to place it in the box. You can edit it before sending; choosing a question does not use a credit.</p><div className="agent-test-suggestions">{["What services do you offer?", "What are your opening hours?", "How much does it cost?", "How can I contact the team?"].map(question => <button key={question} type="button" disabled={loading || Boolean(aiMessage.trim())} onClick={() => setAiMessage(question)}>{question} <span aria-hidden="true">↗</span></button>)}</div><small>Clear the question box to choose another suggestion.</small></section>
    <section className="agent-test-review"><h3>Review the answer</h3><p>Check that it matches your business information, doesn’t invent missing details, and asks the customer to contact the business directly when needed.</p>{editable && <Link href={`/workspace/${workspaceId}/agents/${agentId}/knowledge`}>Update business information →</Link>}</section>
    {conversation.length > 0 && <div aria-label="Test conversation" aria-live="polite">{conversation.map((entry, index) => <div className="agent-test-reply" key={index}><strong>{entry.role === "user" ? "You" : agentName}</strong><p>{entry.content}</p></div>)}<button type="button" className="workspace-action" disabled={loading} onClick={() => { setConversation([]); setAiError(""); }}>Start new conversation</button></div>}
    <form onSubmit={testAi} className="workspace-create-form"><label htmlFor={`ai-question-${agentId}`}>Your question</label><textarea id={`ai-question-${agentId}`} value={aiMessage} onChange={event => setAiMessage(event.target.value)} maxLength={1000} rows={3} required placeholder="Ask a question about this business" /><button className="workspace-action" type="submit" disabled={loading}>{loading ? "Thinking…" : "Send test question"}</button></form>
    {aiError && <p className="workspace-error" role="alert">{aiError}</p>}
  </details>}{(!mode || mode === "website") && <WebsitePreview agentId={agentId} agentName={agentName} workspaceId={workspaceId} editable={editable} settings={websiteSettings} defaultOpen={mode === "website"} />}{(!mode || mode === "demo") && <details open={mode === "demo" || undefined} className="agent-test agent-action-demo"><summary>Try free demo chat</summary>
    <p>Free demo: prepared sample replies only. No AI service is called, and your agent's instructions and business information aren't used. Messages aren't saved.</p>
    <form onSubmit={submit} className="workspace-create-form"><label htmlFor={`question-${agentId}`}>Your question</label><textarea id={`question-${agentId}`} value={message} onChange={event => setMessage(event.target.value)} maxLength={1000} rows={3} required placeholder="For example, what are your opening hours?" /><button className="workspace-action" type="submit">Send demo question</button></form>
    {reply && <div className="agent-test-reply" role="status"><strong>{agentName} · Sample reply</strong><p>{reply.replace(/^Sample reply: /, "")}</p></div>}
  </details>}</>;
}

