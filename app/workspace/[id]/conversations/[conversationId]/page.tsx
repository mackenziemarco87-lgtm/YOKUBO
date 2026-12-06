export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "../conversations.css";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function ConversationHistory({ params, searchParams }: { params: Promise<{ id: string; conversationId: string }>; searchParams: Promise<{ before?: string }> }) {
  const { id, conversationId } = await params;
  if (!uuid.test(id) || !uuid.test(conversationId)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data: membership } = await supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle();
  if (!membership || !["owner", "admin", "executive_housekeeper", "reception"].includes(membership.role)) notFound();
  const state = await searchParams;
  const before = typeof state.before === "string" && /^[1-9]\d{0,17}$/.test(state.before) ? state.before : null;
  let query = supabase.from("sandbox_chat_messages").select("id,role,content,created_at").eq("workspace_id", id).eq("conversation_id", conversationId).order("id", { ascending: false }).limit(101);
  if (before) query = query.lt("id", before);
  const { data, error } = await query;
  const messages = (data || []).slice(0, 100);
  const more = (data?.length || 0) > 100;
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header><section className="workspace-content"><Link className="agent-breadcrumb" href={`/workspace/${id}/conversations`}>← Back to conversations</Link><header className="conversation-hero"><p className="eyebrow">SANDBOX PREVIEW</p><h1>Conversation history<span>.</span></h1><p className="workspace-lede">Browse saved test messages. Times are shown in UTC.</p></header>{error ? <p className="workspace-error" role="alert">Couldn’t load the conversation.</p> : messages.length ? <section className="workspace-create-card">{messages.slice().reverse().map(message => <div className={`conversation-message ${message.role === "visitor" ? "conversation-message-visitor" : ""}`} key={message.id}><strong>{message.role === "visitor" ? "Visitor" : message.role === "staff" ? "Team" : "Assistant"}</strong><p>{message.content}</p><small>{new Date(message.created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</small></div>)}</section> : <p className="workspace-notice">No messages found on this page.</p>}<nav aria-label="Message pages" className="conversation-pagination">{before && <Link href={`/workspace/${id}/conversations/${conversationId}`}>← Latest messages</Link>}{more && <Link href={`/workspace/${id}/conversations/${conversationId}?before=${encodeURIComponent(String(messages[messages.length - 1].id))}`}>Older messages →</Link>}</nav></section></main>;
}

