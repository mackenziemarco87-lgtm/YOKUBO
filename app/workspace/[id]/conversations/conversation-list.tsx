"use client";

import { useState } from "react";
import { ClearConversationForm } from "./clear-form";

type Entry = { id: number; role: string; content: string; created_at: string };
type Conversation = { id: string; agentId: string; agentName: string; entries: Entry[] };

export function ConversationList({ workspaceId, conversations }: { workspaceId: string; conversations: Conversation[] }) {
  const [query, setQuery] = useState("");
  const [agent, setAgent] = useState("all");
  const agents = Array.from(new Map(conversations.map(item => [item.agentId, item.agentName])).entries());
  const search = query.trim().toLocaleLowerCase();
  const filtered = conversations.filter(item => (agent === "all" || item.agentId === agent) && (!search || item.agentName.toLocaleLowerCase().includes(search) || item.entries.some(entry => entry.content.toLocaleLowerCase().includes(search))));

  return <div className="conversation-inbox">
    <div className="conversation-filters">
      <label>Search conversations<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search messages or agent names" /></label>
      <label>Agent<select value={agent} onChange={event => setAgent(event.target.value)}><option value="all">All agents</option>{agents.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    <p className="conversation-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? "conversation" : "conversations"} shown</p>
    {filtered.length === 0 && <p className="workspace-notice">No conversations match your search. Try another word or agent.</p>}
    {filtered.map(item => <details className="conversation-card" key={item.id}>
      <summary><span className="conversation-avatar" aria-hidden="true">{item.agentName.charAt(0).toUpperCase()}</span><span className="conversation-summary"><strong>{item.agentName}</strong><span>{item.entries[0].content}</span></span><span className="conversation-meta"><span>{new Date(item.entries[0].created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</span><span>{item.entries.length} saved {item.entries.length === 1 ? "message" : "messages"}</span></span></summary>
      <div className="conversation-body">{item.entries.slice().reverse().map(entry => <div className={`conversation-message ${entry.role === "visitor" ? "conversation-message-visitor" : ""}`} key={entry.id}><strong>{entry.role === "visitor" ? "Visitor" : "Assistant"}</strong><p>{entry.content}</p></div>)}<ClearConversationForm workspaceId={workspaceId} conversationId={item.id} /></div>
    </details>)}
  </div>;
}

