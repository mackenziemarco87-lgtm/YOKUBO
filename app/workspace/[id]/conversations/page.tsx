export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ClearConversationForm } from "./clear-form";

type Entry = { id: number; agent_id: string; conversation_id: string; role: string; content: string; created_at: string };
export default async function Conversations({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: workspace }, { data: membership }, state] = await Promise.all([
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
    searchParams,
  ]);
  if (!workspace || !membership || !["owner","admin","executive_housekeeper","reception"].includes(membership.role)) notFound();
  const [{ data: messages, error }, { data: agents }] = await Promise.all([
    supabase.from("sandbox_chat_messages").select("id,agent_id,conversation_id,role,content,created_at").eq("workspace_id", id).order("id", { ascending: false }).limit(200),
    supabase.from("hotel_agents").select("id,name").eq("workspace_id", id),
  ]);
  const groups = new Map<string, Entry[]>();
  for (const entry of (messages || []) as Entry[]) { const group = groups.get(entry.conversation_id) || []; group.push(entry); groups.set(entry.conversation_id, group); }
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content"><Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Your agents</Link><p className="eyebrow">SANDBOX PREVIEW</p><h1>Test conversations</h1><p className="workspace-lede">Recent messages from the sandbox website widget for {workspace.name}. Private agent tests are not saved here.</p>
      <p className="workspace-notice">Use sample information. Sandbox chat messages are saved for workspace managers until deleted. The list shows the most recent 200 messages and may show only part of an older conversation.</p>
      {state.status === "cleared" && <p className="workspace-notice" role="status">Test conversation deleted.</p>}{state.status === "error" && <p className="workspace-error" role="alert">Couldn’t delete that conversation.</p>}
      {error ? <p className="workspace-error" role="alert">Couldn’t load test conversations.</p> : groups.size ? Array.from(groups.entries()).map(([conversationId, entries]) => <section className="workspace-create-card" key={conversationId}><h2>{agents?.find(agent => agent.id === entries[0].agent_id)?.name || "Agent"}</h2><p>{new Date(entries[0].created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</p>{entries.slice().reverse().map(entry => <div className="agent-test-reply" key={entry.id}><strong>{entry.role === "visitor" ? "Visitor" : "Assistant"}</strong><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{entry.content}</p></div>)}<ClearConversationForm workspaceId={id} conversationId={conversationId} /></section>) : <section className="workspace-create-card"><h2>No test conversations yet</h2><p>Try the sandbox website widget to see its messages here.</p><Link className="workspace-action" href={`/workspace/${id}/demos`}>Test an agent →</Link></section>}
    </section>
  </main>;
}

