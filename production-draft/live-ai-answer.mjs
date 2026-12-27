// Server-side draft. The caller must authenticate and authorize the agent first.
// Providers, secrets and database access are passed in by the server, never by a user.
export async function generateLiveAnswer({ requestId, agentId, messages, reserve, complete, release, generate }) {
  let reservation;
  try { reservation = await reserve(agentId, requestId); } catch { return { error: 'credit_unavailable' }; }
  if (reservation !== 'reserved') return { error: reservation === 'limit' ? 'credit_limit' : 'credit_unavailable' };

  let reply;
  try {
    reply = await generate(messages);
    if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty response');
  } catch {
    try { await release(requestId); } catch { /* Expiry handles orphaned reservations. */ }
    return { error: 'provider_unavailable' };
  }

  // After a provider response, an uncertain settlement must not be released:
  // the database may already have counted it, and releasing could allow a free retry.
  try {
    if (await complete(requestId) !== true) return { error: 'credit_settlement_uncertain' };
  } catch { return { error: 'credit_settlement_uncertain' }; }
  return { reply: reply.trim() };
}
