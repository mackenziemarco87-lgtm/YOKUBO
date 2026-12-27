import { randomUUID } from 'node:crypto';
import { formatBusinessKnowledge } from './knowledge.js';

// Test-only, at-most-once processing: once a send starts, ambiguous failures are
// never automatically retried, avoiding duplicate WhatsApp messages.
export async function replyToWhatsAppTest({ db, message, phoneId, fetchImpl = fetch, env = process.env }) {
  if (env.YOKUBO_WHATSAPP_AI_TEST_ENABLED !== 'true' || phoneId !== '1506765242519516' || !env.YOKUBO_TEST_OPENROUTER_KEY || !env.META_WHATSAPP_ACCESS_TOKEN || !/^v\d{1,2}\.\d$/.test(env.META_GRAPH_API_VERSION || '')) return 'disabled';
  if (!message || message.type !== 'text' || typeof message.id !== 'string' || typeof message.from !== 'string' || typeof message.text?.body !== 'string' || !message.text.body.trim() || message.text.body.length > 1000) return 'unsupported';
  const { data: claimed, error: claimError } = await db.rpc('claim_whatsapp_test_ai', { target_message: message.id });
  if (claimError) throw new Error('Claim unavailable');
  if (!claimed) return 'skipped';
  const setStatus = async status => { const { error } = await db.from('whatsapp_test_ai_jobs').update({ status, updated_at: new Date().toISOString() }).eq('meta_message_id', message.id); if (error) throw new Error('Job update unavailable'); };
  let reservation; let finished = false;
  try {
    const connection = await db.from('whatsapp_test_connections').select('workspace_id,agent_id').eq('phone_number_id',phoneId).eq('enabled',true).maybeSingle();
    if (connection.error || !connection.data) throw new Error('Connection unavailable');
    const agentResult = await db.from('hotel_agents').select('id,workspace_id,name,job,instructions,knowledge').eq('id',connection.data.agent_id).eq('workspace_id',connection.data.workspace_id).maybeSingle();
    const agent = agentResult.data; if (agentResult.error || !agent) throw new Error('Agent unavailable');
    reservation = randomUUID();
    const credit = await db.rpc('reserve_ai_answer_credit', { target_agent: agent.id, request_uuid: reservation });
    if (credit.error || credit.data !== 'reserved') { reservation = undefined; throw new Error('Credit unavailable'); }
    const ai = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', { method:'POST', headers:{ 'content-type':'application/json', authorization:`Bearer ${env.YOKUBO_TEST_OPENROUTER_KEY}` }, signal:AbortSignal.timeout(30000), body:JSON.stringify({ model:'openrouter/free', max_tokens:512, messages:[{role:'system',content:`You are a private sandbox test assistant. Follow the creator's instructions and use only supplied facts. Do not invent details. You cannot make bookings, contact staff, or take outside actions. Ask the guest to contact the business directly when needed and provide contact details only if present in the facts.\nName: ${agent.name}\nRole: ${agent.job}\nInstructions: ${agent.instructions}\nBusiness facts: ${formatBusinessKnowledge(agent.knowledge)}`},{role:'user',content:message.text.body.trim()}] }) });
    if (!ai.ok) throw new Error('AI unavailable');
    const result = await ai.json(); const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) throw new Error('No AI answer');
    // Mark before sending: timeouts cannot trigger an automatic duplicate.
    await setStatus('sending');
    const sent = await fetchImpl(`https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${phoneId}/messages`, { method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${env.META_WHATSAPP_ACCESS_TOKEN}`},signal:AbortSignal.timeout(15000),body:JSON.stringify({messaging_product:'whatsapp',to:message.from,type:'text',text:{body:reply.trim().slice(0,4000)}}) });
    if (!sent.ok) throw new Error('Send not confirmed');
    const payload = await sent.json(); const sentId = payload.messages?.[0]?.id;
    if (typeof sentId !== 'string' || !sentId) throw new Error('Send not confirmed');
    const settlement = await db.rpc('finish_ai_answer_credit', { request_uuid:reservation, answered:true });
    if (settlement.error || !settlement.data) throw new Error('Credit settlement unavailable');
    finished = true;
    const saved = await db.from('whatsapp_test_messages').insert({ meta_message_id:sentId, phone_number_id:phoneId, workspace_id:agent.workspace_id, agent_id:agent.id, sender:message.from, content:reply.trim().slice(0,4000), direction:'outgoing' });
    if (saved.error) throw new Error('History unavailable');
    await setStatus('sent'); return 'sent';
  } catch {
    try { await setStatus('failed'); } catch { /* Leave the job claimed rather than risking a duplicate. */ }
    return 'failed';
  } finally {
    if (reservation && !finished) await db.rpc('finish_ai_answer_credit', { request_uuid:reservation, answered:false });
  }
}

