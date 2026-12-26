export function generateLiveAnswer(options: {
  requestId: string;
  agentId: string;
  messages: Array<{role: string; content: string}>;
  reserve: (agentId: string, requestId: string) => Promise<string>;
  complete: (requestId: string) => Promise<boolean>;
  release: (requestId: string) => Promise<void>;
  generate: (messages: Array<{role: string; content: string}>) => Promise<string>;
}): Promise<{reply: string; error?: never} | {error: string; reply?: never}>;
