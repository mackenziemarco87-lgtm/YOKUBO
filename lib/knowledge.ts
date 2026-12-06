const marker = "YOKUBO_KNOWLEDGE_V1\n";
const labels = { existing: "Existing information", services: "Services and products", prices: "Prices", hours: "Opening hours", policies: "Policies and common questions" } as const;

export function formatBusinessKnowledge(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "No business facts provided.";
  if (!value.startsWith(marker)) return value;
  try {
    const data: unknown = JSON.parse(value.slice(marker.length));
    if (!data || typeof data !== "object" || Array.isArray(data)) return value;
    const record = data as Record<string, unknown>;
    const keys = Object.keys(labels) as Array<keyof typeof labels>;
    if (keys.some(key => typeof record[key] !== "string") || Object.keys(record).some(key => !keys.includes(key as keyof typeof labels))) return value;
    return keys.map(key => ({ label: labels[key], text: (record[key] as string).trim() })).filter(section => section.text).map(section => `${section.label}:\n${section.text}`).join("\n\n") || "No business facts provided.";
  } catch { return value; }
}

