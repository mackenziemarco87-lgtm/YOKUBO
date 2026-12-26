// This pipeline stores text messages only; unsupported messages are retried instead of lost.
import { replyToWhatsAppTest } from './whatsapp-test-ai.js';
export async function ingestWhatsAppTest(event, db) {
  for (const entry of event.entry) {
    for (const change of entry.changes || []) {
      if (change.field !== 'messages') continue;
      const value = change.value || {};
      if (!Array.isArray(value.messages) || value.messages.length === 0) continue;
      const phoneId = value.metadata?.phone_number_id;
      if (typeof phoneId !== 'string') throw new Error('Missing number');
      const { data: connection, error } = await db.from('whatsapp_test_connections').select('workspace_id,agent_id').eq('phone_number_id', phoneId).eq('enabled', true).maybeSingle();
      if (error || !connection) throw new Error('Connection unavailable');
      const rows = value.messages.map(message => {
        if (message.type !== 'text' || typeof message.id !== 'string' || typeof message.from !== 'string' || typeof message.text?.body !== 'string' || !message.text.body.trim() || message.text.body.length > 4096) throw new Error('Unsupported message');
        return { meta_message_id: message.id, phone_number_id: phoneId, workspace_id: connection.workspace_id, agent_id: connection.agent_id, sender: message.from, content: message.text.body };
      });
      const saved = await db.from('whatsapp_test_messages').upsert(rows, { onConflict: 'meta_message_id', ignoreDuplicates: true });
      if (saved.error) throw new Error('Storage unavailable');
      for (const message of value.messages) await replyToWhatsAppTest({ db, message, phoneId });
    }
  }
}

