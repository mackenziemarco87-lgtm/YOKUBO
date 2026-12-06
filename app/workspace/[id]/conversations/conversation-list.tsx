"use client";

import { useState } from "react";
import Link from "next/link";
import { ClearConversationForm } from "./clear-form";
import { setFollowUp, saveConversationNote, sendSandboxReply } from "./actions";

type Entry = { id: number; role: string; content: string; created_at: string };
type Conversation = { id: string; agentId: string; agentName: string; needsFollowup: boolean; internalNote: string; truncated: boolean; entries: Entry[] };

export function ConversationList({ workspaceId, conversations, followupAvailable, canEditAgent }: { workspaceId: string; conversations: Conversation[]; followupAvailable: boolean; canEditAgent: boolean }) {
  const [query, setQuery] = useState("");
  const [agent, setAgent] = useState("all");
  const [followupOnly, setFollowupOnly] = useState(false);
  const agents = Array.from(new Map(conversations.map(item => [item.agentId, item.agentName])).entries());
  const search = query.trim().toLocaleLowerCase();
  const followupCount = conversations.filter(item => item.needsFollowup).length;
  const filtered = conversations.filter(item => (!followupOnly || item.needsFollowup) && (agent === "all" || item.agentId === agent) && (!search || item.agentName.toLocaleLowerCase().includes(search) || item.internalNote.toLocaleLowerCase().includes(search) || item.entries.some(entry => entry.content.toLocaleLowerCase().includes(search))));

  return <div className="conversation-inbox">
    <div className="conversation-overview" aria-label="Recent test inbox overview"><div><span>RECENT TEST CHATS</span><strong>{conversations.length}</strong><small>Conversations in the loaded messages</small></div><div><span>NEED FOLLOW-UP</span><strong>{followupAvailable ? followupCount : "—"}</strong><small>{followupAvailable ? "Marked for your team to review" : "Status currently unavailable"}</small></div></div>
    <div className="conversation-filters">
      <label>Search conversations<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search messages, notes or agent names" /></label>
      <label>Agent<select value={agent} onChange={event => setAgent(event.target.value)}><option value="all">All agents</option>{agents.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    {followupAvailable && <label className="conversation-followup-filter"><input type="checkbox" checked={followupOnly} onChange={event => setFollowupOnly(event.target.checked)} /> Only show conversations needing follow-up</label>}
    <p className="conversation-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? "conversation" : "conversations"} shown</p>
    {filtered.length === 0 && <p className="workspace-notice">No conversations match your search. Try another word or agent.</p>}
    {filtered.map(item => <details className="conversation-card" key={item.id}>
      <summary><span className="conversation-avatar" aria-hidden="true">{item.agentName.charAt(0).toUpperCase()}</span><span className="conversation-summary"><strong>{item.agentName}</strong><span>{item.entries[0].content}</span></span><span className="conversation-meta">{item.needsFollowup && <strong className="conversation-followup-badge">Needs follow-up</strong>}{item.internalNote.trim() && <span className="conversation-note-indicator">Internal note added</span>}<span>{new Date(item.entries[0].created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</span><span>{item.entries.length} saved {item.entries.length === 1 ? "message" : "messages"}</span></span></summary>
      <div className="conversation-body">{item.truncated && <p className="conversation-followup-note">Showing the latest 100 messages. <Link href={`/workspace/${workspaceId}/conversations/${item.id}`}>Open full history →</Link></p>}{item.entries.slice().reverse().map(entry => <div className={`conversation-message ${entry.role === "visitor" ? "conversation-message-visitor" : ""}`} key={entry.id}><strong>{entry.role === "visitor" ? "Visitor" : entry.role === "staff" ? "Team" : "Assistant"}</strong><p>{entry.content}</p></div>)}<form action={sendSandboxReply} className="conversation-note"><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="conversation_id" value={item.id} /><label htmlFor={`reply-${item.id}`}>Reply in sandbox</label><p>The person testing must keep the same chat open and select “Check for team replies.” This does not send email or a message to another channel.</p><textarea id={`reply-${item.id}`} name="reply" maxLength={1000} rows={3} required placeholder="Write a test reply…" /><button className="workspace-action" type="submit">Save sandbox reply</button></form><aside className="conversation-improve"><strong>Improve this agent</strong><p>Notice a missing or incorrect answer? Review the business facts, update them, then test the agent again.</p>{canEditAgent ? <><Link href={`/workspace/${workspaceId}/agents/${item.agentId}/knowledge`}>Edit business information →</Link><Link href={`/workspace/${workspaceId}/agents/${item.agentId}/ai`}>Test this agent →</Link></> : <p>Ask a workspace owner or administrator to update the agent’s information.</p>}</aside>{followupAvailable && <><form action={setFollowUp}><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="conversation_id" value={item.id} /><input type="hidden" name="followup" value={item.needsFollowup ? "false" : "true"} /><button className="workspace-action" type="submit">{item.needsFollowup ? "Remove follow-up mark" : "Mark for follow-up"}</button><p className="conversation-followup-note">This is an internal reminder; it does not contact the visitor.</p></form><form action={saveConversationNote} className="conversation-note"><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="conversation_id" value={item.id} /><label htmlFor={`note-${item.id}`}>Internal note</label><p>For workspace managers only; not sent to the visitor.</p><textarea id={`note-${item.id}`} name="note" defaultValue={item.internalNote} maxLength={1000} rows={3} placeholder="For example: add the cancellation policy to the agent’s information." /><button className="workspace-action" type="submit">Save note</button></form></>}<ClearConversationForm workspaceId={workspaceId} conversationId={item.id} /></div>
    </details>)}
  </div>;
}

