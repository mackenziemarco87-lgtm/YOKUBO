export function getSandboxBillingConfig(env: NodeJS.ProcessEnv): { origin: string; prices: Record<'pro'|'premium'|'hotel',string>; amounts: Record<'pro'|'premium'|'hotel',number> } | null;
