export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ConversationList } from "./conversation-list";
import "./conversations.css";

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
  const [{ data: messages, error }, { data: agents }, { data: flags, error: flagsError }] = await Promise.all([
    supabase.from("sandbox_chat_messages").select("id,agent_id,conversation_id,role,content,created_at").eq("workspace_id", id).order("id", { ascending: false }).limit(200),
    supabase.from("hotel_agents").select("id,name").eq("workspace_id", id),
    supabase.from("sandbox_conversation_flags").select("conversation_id,needs_followup,internal_note").eq("workspace_id", id),
  ]);
  const groups = new Map<string, Entry[]>();
  for (const entry of (messages || []) as Entry[]) { const group = groups.get(entry.conversation_id) || []; group.push(entry); groups.set(entry.conversation_id, group); }
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content"><Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Your agents</Link><header className="conversation-hero"><p className="eyebrow">SANDBOX PREVIEW</p><h1>Test conversations<span>.</span></h1><p className="workspace-lede">Recent messages from the sandbox website widget for {workspace.name}. Private agent tests are not saved here.</p></header>
      <p className="workspace-notice">Use sample information. Sandbox chat messages are saved for workspace managers until deleted. The list shows the most recent 200 messages and may show only part of an older conversation.</p>
      {state.status === "cleared" && <p className="workspace-notice" role="status">Test conversation deleted.</p>}{state.status === "error" && <p className="workspace-error" role="alert">Couldn’t delete that conversation.</p>}
      {state.status === "followup_saved" && <p className="workspace-notice" role="status">Follow-up status updated.</p>}{state.status === "followup_error" && <p className="workspace-error" role="alert">Couldn’t update follow-up status.</p>}
      {state.status === "note_saved" && <p className="workspace-notice" role="status">Internal note saved.</p>}{state.status === "note_error" && <p className="workspace-error" role="alert">Couldn’t save the internal note.</p>}
      {flagsError && <p className="workspace-error" role="alert">Follow-up status is unavailable. Test conversations are still shown below.</p>}
      {error ? <p className="workspace-error" role="alert">Couldn’t load test conversations.</p> : groups.size ? <ConversationList workspaceId={id} canEditAgent={["owner", "admin"].includes(membership.role)} followupAvailable={!flagsError} conversations={Array.from(groups.entries()).map(([conversationId, entries]) => ({ id: conversationId, agentId: entries[0].agent_id, agentName: agents?.find(agent => agent.id === entries[0].agent_id)?.name || "Agent", needsFollowup: Boolean(flags?.find(flag => flag.conversation_id === conversationId)?.needs_followup), internalNote: flags?.find(flag => flag.conversation_id === conversationId)?.internal_note || "", entries }))} /> : <section className="workspace-create-card"><h2>No test conversations yet</h2><p>Try the sandbox website widget to see its messages here.</p><Link className="workspace-action" href={`/workspace/${id}/demos`}>Test an agent →</Link></section>}
    </section>
  </main>;
}

