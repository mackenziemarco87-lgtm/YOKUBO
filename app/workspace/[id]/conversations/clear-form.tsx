"use client";
import { clearConversation } from "./actions";

export function ClearConversationForm({ workspaceId, conversationId }: { workspaceId: string; conversationId: string }) {
  return <form action={clearConversation} onSubmit={event => { if (!window.confirm("Delete this sandbox conversation? This cannot be undone.")) event.preventDefault(); }}>
    <input type="hidden" name="workspace_id" value={workspaceId} />
    <input type="hidden" name="conversation_id" value={conversationId} />
    <button className="workspace-action" type="submit">Delete test conversation</button>
  </form>;
}

