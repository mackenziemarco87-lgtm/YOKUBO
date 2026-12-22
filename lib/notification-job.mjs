import { processGmailNotification } from './gmail-worker.mjs';

const database = 'https://pwyvmcjmzfynfcdplmqx.supabase.co';
const owner = 'digitalsolutions.ai01@gmail.com';

// The verification mode does not claim queue items or send an email.
export async function runNotificationJob({ createClient, env = process.env, send = fetch }) {
  if (env.VERCEL_ENV !== 'production') return { state: 'disabled' };
  const mode = env.YOKUBO_PRODUCTION_NOTIFICATIONS_ENABLED;
  if (mode !== 'verify' && mode !== 'true') return { state: 'disabled' };
  if (env.NEXT_PUBLIC_SUPABASE_URL !== database || env.YOKUBO_PRODUCTION_EMAIL_PROVIDER !== 'gmail' || env.YOKUBO_GMAIL_SENDER !== owner || env.YOKUBO_NOTIFICATION_TO !== owner || !env.SUPABASE_SERVICE_ROLE_KEY || !env.YOKUBO_GMAIL_CLIENT_ID || !env.YOKUBO_GMAIL_CLIENT_SECRET || !env.YOKUBO_GMAIL_REFRESH_TOKEN) return { state: 'not_configured' };
  const db = createClient(database, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  if (mode === 'verify') {
    try {
      // A NULL lease token cannot match a lease, so this restricted RPC changes no rows.
      const { data, error, status } = await db.rpc('finish_deletion_prod_notification', { item_id: -1, token: null, outcome: 'retry' });
      if (error || data !== false) { const code = typeof error?.code === 'string' && /^[A-Z0-9]{1,12}$/.test(error.code) ? error.code : 'unknown'; return { state: `database_unavailable_${Number.isInteger(status) ? status : 0}_${code}` }; }
      const tokenResponse = await send('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.YOKUBO_GMAIL_CLIENT_ID, client_secret: env.YOKUBO_GMAIL_CLIENT_SECRET, refresh_token: env.YOKUBO_GMAIL_REFRESH_TOKEN, grant_type: 'refresh_token' }), signal: AbortSignal.timeout(8000), redirect: 'error' });
      if (!tokenResponse.ok) return { state: 'authorization_unavailable' };
      const token = await tokenResponse.json();
      if (typeof token?.access_token !== 'string' || !token.access_token) return { state: 'authorization_unavailable' };
      const identityResponse = await send('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(8000), redirect: 'error' });
      if (!identityResponse.ok) return { state: 'authorization_unavailable' };
      const identity = await identityResponse.json();
      return { state: identity?.email?.toLowerCase() === owner && identity.email_verified === true ? 'verified' : 'authorization_unavailable' };
    } catch { return { state: 'verification_unavailable' }; }
  }
  for (let i = 0; i < 10; i++) {
    const result = await processGmailNotification({ env, send, claim: async () => { const { data, error } = await db.rpc('claim_deletion_prod_gmail_notification'); if (error) throw new Error('Claim failed'); return data?.[0] ?? null; }, finish: async (id, leaseToken, state, providerId, httpStatus) => { const { data, error } = await db.rpc('finish_deletion_prod_notification', { item_id: id, token: leaseToken, outcome: state, provider_message_id: providerId, http_status: httpStatus }); if (error) throw new Error('Finish failed'); return data === true; } });
    if (result.state === 'idle') return result;
    if (result.state !== 'accepted') return { state: result.state };
  }
  return { state: 'batch_complete' };
}

