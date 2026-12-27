export function processLiveStripeEvent(options: {
  env: NodeJS.ProcessEnv; body: string; signature: string | null;
  verify: (body: string, signature: string, secret: string) => unknown;
  claim: (id: string) => Promise<string | null>;
  retrieve: (id: string) => Promise<unknown>;
  finish: (id: string, lease: string, record: Record<string, unknown>) => Promise<boolean>;
}): Promise<{ status: number }>;
export const processSandboxStripeEvent: typeof processLiveStripeEvent;
