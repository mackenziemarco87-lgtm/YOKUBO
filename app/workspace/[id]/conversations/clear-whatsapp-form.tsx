"use client";
import { deleteWhatsAppTestMessage } from "./actions";

export function ClearWhatsAppForm({ workspaceId, messageId }: { workspaceId: string; messageId: string }) {
  return <form action={deleteWhatsAppTestMessage} onSubmit={event => { if (!window.confirm("Delete this WhatsApp test message? This cannot be undone.")) event.preventDefault(); }}>
    <input type="hidden" name="workspace_id" value={workspaceId} />
    <input type="hidden" name="message_id" value={messageId} />
    <button className="workspace-action" type="submit">Delete this test message</button>
  </form>;
}

