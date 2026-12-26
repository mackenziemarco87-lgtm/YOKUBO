// Gmail does not provide the provider idempotency key used by the Resend draft.
// A network failure or server error after sending is therefore uncertain, not safe to retry automatically.
const addressPattern = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/;

export async function attemptGmailNotification({ from, to, accessToken, send = fetch }) {
  if (typeof from !== 'string' || typeof to !== 'string' || !addressPattern.test(from) || !addressPattern.test(to) || !accessToken) return { state: 'configuration_error' };
  const message = [
    `From: ${from}`,
    `To: ${to}`,
    'Subject: YOKUBO: account deletion request',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    'An account deletion request is waiting in the YOKUBO admin inbox. Sign in to review it.',
  ].join('\r\n');
  try {
    const response = await send('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: Buffer.from(message, 'utf8').toString('base64url') }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const body = await response.json().catch(() => null);
      return typeof body?.id === 'string' && body.id ? { state: 'accepted', providerId: body.id } : { state: 'uncertain' };
    }
    if (response.status === 429) return { state: 'retry', httpStatus: 429 };
    if (response.status >= 500 || response.status === 408) return { state: 'uncertain', httpStatus: response.status };
    return { state: 'failed', httpStatus: response.status };
  } catch { return { state: 'uncertain' }; }
}


