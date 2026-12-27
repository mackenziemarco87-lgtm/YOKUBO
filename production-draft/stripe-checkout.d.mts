export function beginReservedCheckout(options: {
  env: NodeJS.ProcessEnv; plan: string; user: { id: string; email: string }; origin: string | null;
  price: unknown; subscriptions: unknown[];
  claim: (user: string, params: Record<string, unknown>) => Promise<string | null>;
  create: (params: Record<string, unknown>, options: { idempotencyKey: string }) => Promise<unknown>;
  attach: (user: string, token: string, session: string) => Promise<boolean>;
}): Promise<{ state: string; url?: string }>;
export const beginSandboxCheckout: typeof beginReservedCheckout;
export function recoverUncertainCheckout(options: {
  env: NodeJS.ProcessEnv; reservation: Record<string, unknown>; create: (params: Record<string, unknown>, options: { idempotencyKey: string }) => Promise<unknown>;
  attach: (user: string, token: string, session: string) => Promise<boolean>;
}): Promise<{ state: string; session_id?: string }>;
export function recoverExpiredCheckout(options: {
  env: NodeJS.ProcessEnv; session: unknown;
  release: (user: string, token: string, session: string) => Promise<boolean>;
}): Promise<boolean>;
export function recoverCompletedCheckout(options: {
  env: NodeJS.ProcessEnv; session: unknown; subscriptions: unknown[];
  release: (user: string, token: string, session: string) => Promise<boolean>;
}): Promise<boolean>;
