export function getLiveAiConfig(env: NodeJS.ProcessEnv): { key: string; model: string; provider:{data_collection:'deny';zdr:true;max_price:{prompt:number;completion:number}} } | null;
