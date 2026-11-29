"use client";
import { useState } from "react";

function sampleReply(question: string): string {
  const text = question.toLocaleLowerCase();
  if (/breakfast|desayuno|petit.déjeuner/.test(text)) return "Sample reply: Please ask the front desk for this hotel's breakfast hours. This demo doesn't know the hotel's actual schedule.";
  if (/towel|toalla|serviette/.test(text)) return "Sample reply: Please contact the front desk to request extra towels. This demo can't send requests to staff.";
  if (/check.?in|check.?out|arrival|salida/.test(text)) return "Sample reply: Please check with the front desk for the hotel's check-in and check-out times. This demo doesn't know the actual times.";
  return "Sample reply: Thank you for your question. Please contact the hotel team for accurate information. This free demo uses prepared answers and can't understand every question.";
}

export function AgentTest({ agentId, agentName }: { agentId: string; agentName: string }) {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim()) setReply(sampleReply(message));
  }
  return <details className="agent-test"><summary>Try free demo chat</summary>
    <p>Free demo: prepared sample replies only. No AI service is called, and your agent's instructions and hotel records aren't used. Messages aren't saved.</p>
    <form onSubmit={submit} className="workspace-create-form"><label htmlFor={`question-${agentId}`}>Your question</label><textarea id={`question-${agentId}`} value={message} onChange={event => setMessage(event.target.value)} maxLength={1000} rows={3} required placeholder="For example, what time is breakfast?" /><button className="workspace-action" type="submit">Send demo question</button></form>
    {reply && <div className="agent-test-reply" role="status"><strong>{agentName} · Sample reply</strong><p>{reply.replace(/^Sample reply: /, "")}</p></div>}
  </details>;
}

