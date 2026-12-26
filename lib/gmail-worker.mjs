import { attemptGmailNotification } from './gmail-delivery.mjs';

const EXPECTED_SENDER = 'digitalsolutions.ai01@gmail.com';
const EXPECTED_DATABASE = 'https://pwyvmcjmzfynfcdplmqx.supabase.co';

// Draft adapter. No credentials are persisted or logged here.
export async function processGmailNotification({ claim, finish, env = process.env, send = fetch }) {
  const { VERCEL_ENV, NEXT_PUBLIC_SUPABASE_URL, YOKUBO_PRODUCTION_NOTIFICATIONS_ENABLED, YOKUBO_GMAIL_SENDER, YOKUBO_NOTIFICATION_TO, YOKUBO_GMAIL_CLIENT_ID, YOKUBO_GMAIL_CLIENT_SECRET, YOKUBO_GMAIL_REFRESH_TOKEN } = env;
  if (VERCEL_ENV !== 'production' || NEXT_PUBLIC_SUPABASE_URL !== EXPECTED_DATABASE || YOKUBO_PRODUCTION_NOTIFICATIONS_ENABLED !== 'true' || YOKUBO_GMAIL_SENDER !== EXPECTED_SENDER || YOKUBO_NOTIFICATION_TO !== EXPECTED_SENDER || !YOKUBO_GMAIL_CLIENT_ID || !YOKUBO_GMAIL_CLIENT_SECRET || !YOKUBO_GMAIL_REFRESH_TOKEN) return { state: 'not_configured' };

  let tokenResponse;
  try {
    tokenResponse = await send('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: YOKUBO_GMAIL_CLIENT_ID, client_secret: YOKUBO_GMAIL_CLIENT_SECRET, refresh_token: YOKUBO_GMAIL_REFRESH_TOKEN, grant_type: 'refresh_token' }).toString(),
      signal: AbortSignal.timeout(8000),
    });
  } catch { return { state: 'authorization_unavailable' }; }
  if (!tokenResponse.ok) return { state: 'authorization_unavailable' };
  const tokenData = await tokenResponse.json().catch(() => null);
  if (typeof tokenData?.access_token !== 'string' || !tokenData.access_token) return { state: 'authorization_unavailable' };

  const item = await claim();
  if (!item) return { state: 'idle' };
  const result = await attemptGmailNotification({ from: YOKUBO_GMAIL_SENDER, to: YOKUBO_NOTIFICATION_TO, accessToken: tokenData.access_token, send });
  const state = result.state === 'configuration_error' ? 'failed' : result.state;
  const saved = await finish(item.id, item.lease_token, state, result.providerId ?? null, result.httpStatus ?? null);
  return { state: saved ? state : 'lease_lost' };
}


