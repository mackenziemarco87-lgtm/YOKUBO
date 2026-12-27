import Link from "next/link";
import "../platform-tools.css";
export const dynamic = "force-dynamic";
export default function AIConnections() {
  const enabled = process.env.YOKUBO_TEST_AI_ENABLED === "true";
  const configured = Boolean(process.env.YOKUBO_TEST_OPENROUTER_KEY);
  return <main className="platform-tool"><p className="tool-eyebrow">YOUR AI SETUP</p><h1>AI connections.</h1><p>See the shared AI service used by this test preview.</p><div className="tool-grid"><section className="tool-card"><h2>OpenRouter test service</h2><p><strong>{enabled && configured ? "Configured for test requests" : "Not available in this preview"}</strong></p><p>This status checks configuration only. It does not confirm that the provider will respond or that a particular model is available.</p><Link href="/workspace">Open an agent test →</Link></section><section className="tool-card"><h2>Your own AI provider</h2><p>Personal provider connections and key management are not available yet. AI tests use the shared sandbox configuration.</p><Link href="/plans#ai-credits">Review test credits →</Link></section></div></main>;
}
