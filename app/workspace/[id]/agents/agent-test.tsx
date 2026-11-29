"use client";
import { useState } from "react";

export function AgentTest({ agentId, agentName }: { agentId: string; agentName: string }) {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setReply("");
    try {
      const response = await fetch("/api/agent-test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agentId, message }) });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Unable to test the agent.");
      setReply(data.reply);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to test the agent."); }
    finally { setBusy(false); }
  }
  return <details className="agent-test"><summary>Test {agentName}</summary>
    <p>Private test: one question at a time. No hotel records or messaging channels are connected. Up to 10 attempts per day (UTC) while testing.</p>
    <form onSubmit={submit} className="workspace-create-form"><label htmlFor={`question-${agentId}`}>Your question</label><textarea id={`question-${agentId}`} value={message} onChange={event => setMessage(event.target.value)} maxLength={1000} rows={3} required placeholder="For example, what time is breakfast?" /><button className="workspace-action" disabled={busy} type="submit">{busy ? "Thinking…" : "Send test question"}</button></form>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {reply && <div className="agent-test-reply" role="status"><strong>{agentName}</strong><p>{reply}</p></div>}
  </details>;
}

