type Message = {role: string; content: string};
type Context = {enabled: boolean; subscriptionActive: boolean; websiteOrigin: string; publicId: string; agentId: string; systemPrompt: string};
export function answerWebsiteMessage(options: {
  context: Context; origin: string; visitorHash: string; body: unknown; requestId: string;
  rate: (id: string, hash: string) => Promise<boolean>;
  reserve: (agentId: string, requestId: string) => Promise<string>;
  complete: (requestId: string) => Promise<boolean>;
  release: (requestId: string) => Promise<void>;
  generate: (messages: Message[]) => Promise<string>;
}): Promise<{reply: string; error?: never} | {error: string; reply?: never}>;
