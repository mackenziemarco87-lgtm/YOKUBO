export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "../../platform-tools.css";
type Metric = { agent_id: string; agent_name: string; conversations: number; visitor_messages: number; ai_replies: number; latest_message: string | null };
export default async function Performance({ params }: { params: Promise<{id:string}> }) {
  const { id } = await params; const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { data, error } = await db.rpc("sandbox_workspace_performance", { target_workspace: id }); const rows = (data ?? []) as Metric[];
  return <main className="platform-tool"><p className="tool-eyebrow">SANDBOX INSIGHTS</p><h1>Performance.</h1><p>Understand how your agents are being tested in this workspace.</p><p className="tool-notice">Last 30 days · Saved website test conversations only. These figures are not live customer analytics or a measure of answer quality.</p>{error ? <section className="tool-card"><h2>Insights unavailable</h2><p>Only workspace managers can view these figures. The sandbox update may still be needed.</p></section> : <><div className="tool-grid"><section className="tool-card"><h2>{rows.reduce((n,r)=>n+Number(r.conversations),0)}</h2><p>Agent conversations</p></section><section className="tool-card"><h2>{rows.reduce((n,r)=>n+Number(r.visitor_messages),0)}</h2><p>Visitor test messages</p></section><section className="tool-card"><h2>{rows.reduce((n,r)=>n+Number(r.ai_replies),0)}</h2><p>AI test replies</p></section></div><section className="tool-card"><h2>By agent</h2>{rows.length ? <ul className="tool-list">{rows.map(r=><li key={r.agent_id}><strong>{r.agent_name}</strong><p>{r.conversations} conversations · {r.visitor_messages} visitor messages · {r.ai_replies} AI replies</p><Link href={`/workspace/${id}/agents/${r.agent_id}/ai`}>Test this agent →</Link></li>)}</ul> : <p>No agents in this workspace yet.</p>}<Link href={`/workspace/${id}/conversations`}>Open test conversations →</Link></section></>}</main>;
}
