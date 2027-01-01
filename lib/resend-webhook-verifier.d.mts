export function verifyResendWebhook(input: { rawBody: string; id: string | null; timestamp: string | null; signature: string | null; secret: string; now?: number }): boolean;
