import {generateLiveAnswer} from './live-ai-answer.mjs';

// Draft orchestration for a public website request. The server must get context
// from its database, derive visitorHash from a trusted edge IP, enforce request
// size limits, and apply independent edge abuse controls before calling this.
export async function answerWebsiteMessage({context,origin,visitorHash,body,requestId,rate,reserve,complete,release,generate}) {
  let validOrigin = false;
  try { const parsed = new URL(origin); validOrigin = parsed.protocol === 'https:' && parsed.origin === origin; } catch { /* Invalid origin. */ }
  if (!context?.enabled || !context.subscriptionActive || typeof origin !== 'string' || origin !== context.websiteOrigin ||
      !validOrigin || typeof context.systemPrompt !== 'string' || !context.systemPrompt.trim() ||
      typeof context.publicId !== 'string' || typeof context.agentId !== 'string' ||
      typeof visitorHash !== 'string' || !/^[0-9a-f]{64}$/.test(visitorHash)) return {error:'unavailable'};
  if (!body || typeof body !== 'object' || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 1000 ||
      !Array.isArray(body.history) || body.history.length > 4 || body.history.length % 2 !== 0 ||
      body.history.some((x,i)=>!x || typeof x !== 'object' || x.role !== (i % 2 ? 'assistant' : 'user') || typeof x.content !== 'string' || !x.content.trim() || x.content.length > 1200)) return {error:'invalid_message'};
  try { if (await rate(context.publicId,visitorHash) !== true) return {error:'rate_limit'}; }
  catch { return {error:'unavailable'}; }
  // Configuration and knowledge come only from the server-owned context.
  const messages=[{role:'system',content:context.systemPrompt},...body.history.map(x=>({role:x.role,content:x.content})),{role:'user',content:body.message.trim()}];
  return generateLiveAnswer({requestId,agentId:context.agentId,messages,reserve,complete,release,generate});
}
