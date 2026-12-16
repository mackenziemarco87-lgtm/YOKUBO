// Best-effort sandbox alert. The deletion request remains in the admin inbox if delivery fails.
export async function sendDeletionTestNotification({ env = process.env, send = fetch } = {}) {
  if (env.VERCEL_ENV !== 'preview' || !env.YOKUBO_TEST_RESEND_API_KEY || !env.YOKUBO_TEST_NOTIFICATION_FROM) return false;
  try {
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.YOKUBO_TEST_RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.YOKUBO_TEST_NOTIFICATION_FROM,
        to: ['digitalsolutions.ai01@gmail.com'],
        subject: 'YOKUBO test: account deletion request',
        text: 'A new test deletion request is waiting in the YOKUBO admin request inbox. Sign in to the test preview to review it. This message does not confirm that an account has been deleted.',
      }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch { return false; }
}
