import { attemptDeletionDelivery } from './deletion-delivery.mjs';

// claim and finish are privileged, server-only database adapters.
export async function processOneDeletionNotification({ claim, finish, env = process.env, send = fetch }) {
  if (env.VERCEL_ENV !== 'preview' || !env.YOKUBO_TEST_RESEND_API_KEY || !env.YOKUBO_TEST_NOTIFICATION_FROM) return { state: 'not_configured' };
  const item = await claim();
  if (!item) return { state: 'idle' };
  const result = await attemptDeletionDelivery({ idempotencyKey: `yokubo-test-deletion/${item.request_id}`, apiKey: env.YOKUBO_TEST_RESEND_API_KEY, from: env.YOKUBO_TEST_NOTIFICATION_FROM, to: 'digitalsolutions.ai01@gmail.com', send });
  const state = result.state === 'configuration_error' ? 'failed' : result.state;
  const recorded = await finish(item.id, item.lease_token, state, result.providerId ?? null, result.httpStatus ?? null);
  return { state: recorded ? state : 'lease_lost' };
}
