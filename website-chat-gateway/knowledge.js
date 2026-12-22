const marker = "YOKUBO_KNOWLEDGE_V1\n";
const labels = { existing: "Existing information", services: "Services and products", prices: "Prices", hours: "Opening hours", policies: "Policies and common questions" };
export function formatBusinessKnowledge(value) {
    if (typeof value !== "string" || !value.trim())
        return "No business facts provided.";
    if (!value.startsWith(marker))
        return value;
    try {
        const data = JSON.parse(value.slice(marker.length));
        if (!data || typeof data !== "object" || Array.isArray(data))
            return value;
        const record = data;
        const keys = Object.keys(labels);
        if (keys.some(key => typeof record[key] !== "string") || Object.keys(record).some(key => !keys.includes(key)))
            return value;
        return keys.map(key => ({ label: labels[key], text: record[key].trim() })).filter(section => section.text).map(section => `${section.label}:\n${section.text}`).join("\n\n") || "No business facts provided.";
    }
    catch {
        return value;
    }
}

