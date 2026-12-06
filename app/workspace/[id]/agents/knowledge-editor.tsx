"use client";

import { useState } from "react";
import { updateAgentKnowledge } from "./actions";

const templates = {
  essentials: { title: "Business essentials", text: "Business name: [name]\nWhat we offer: [services or products]\nOpening hours and time zone: [hours]\nContact details: [contact information]" },
  policies: { title: "Policies and questions", text: "Frequently asked questions: [questions and verified answers]\nBooking, return or cancellation policy: [policy]\nWhen to ask a person for help: [contact or handoff instructions]" },
  hospitality: { title: "Hotel or travel", text: "Property or destination: [name and location]\nGuest services: [services]\nCheck-in and check-out or departure times: [verified times]\nBooking and availability: [how guests can ask the team]" },
};

export function KnowledgeEditor({ workspaceId, agentId, initialKnowledge }: { workspaceId: string; agentId: string; initialKnowledge: string | null }) {
  const [knowledge, setKnowledge] = useState(initialKnowledge || "");
  const [notice, setNotice] = useState("");
  function addTemplate(text: string) {
    const next = [knowledge.trimEnd(), text].filter(Boolean).join("\n\n");
    if (next.length > 12000) { setNotice("There isn’t enough room for this template. Shorten your information first."); return; }
    setKnowledge(next); setNotice("Template added below your existing information. Replace the bracketed prompts with real details before saving.");
  }
  return <div className="knowledge-editor"><p>Give your agent accurate details about the business. Add only information you want it to share with customers.</p>
    <div className="knowledge-templates"><strong>Need a starting point?</strong><p>Add a template, then replace the prompts with your own information.</p><div>{Object.entries(templates).map(([key, template]) => <button key={key} type="button" onClick={() => addTemplate(template.text)}>＋ {template.title}</button>)}</div></div>
    {notice && <p role="status">{notice}</p>}
    <form action={updateAgentKnowledge} className="workspace-create-form"><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="agent_id" value={agentId} /><label htmlFor="agent-knowledge">Business information</label><textarea id="agent-knowledge" name="knowledge" value={knowledge} onChange={event => setKnowledge(event.target.value)} maxLength={12000} rows={14} aria-describedby="knowledge-help" /><small id="knowledge-help">{knowledge.length.toLocaleString()} / 12,000 characters · Check prices, hours and policies before saving.</small><button className="workspace-action" type="submit">Save information</button></form>
  </div>;
}

