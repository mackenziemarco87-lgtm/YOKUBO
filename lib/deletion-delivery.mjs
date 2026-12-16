// A provider acceptance is not a delivery confirmation. Caller persists state.
export async function attemptDeletionDelivery({ idempotencyKey, apiKey, from, to, send = fetch }) {
  if (!idempotencyKey || !apiKey || !from || !to) return { state: 'configuration_error' };
  try {
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ from, to: [to], subject: 'YOKUBO test: account deletion request', text: 'A test account deletion request is waiting in the YOKUBO admin inbox. Sign in to review it.' }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const body = await response.json().catch(() => null);
      return typeof body?.id === 'string' && body.id ? { state: 'accepted', providerId: body.id } : { state: 'retry' };
    }
    if (response.status === 408 || response.status === 409 || response.status === 429 || response.status >= 500) return { state: 'retry', httpStatus: response.status };
    return { state: 'failed', httpStatus: response.status };
  } catch { return { state: 'retry' }; }
}
