type QueueItem = { id: number; request_id: number; lease_token: string };
export function processOneDeletionNotification(options: {
  claim: () => Promise<QueueItem | null>;
  finish: (id: number, leaseToken: string, state: string, providerId: string | null, httpStatus: number | null) => Promise<boolean>;
  env?: NodeJS.ProcessEnv;
  send?: typeof fetch;
}): Promise<{ state: string }>;
