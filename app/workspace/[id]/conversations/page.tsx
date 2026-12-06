export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ConversationList } from "./conversation-list";
import { ClearWhatsAppForm } from "./clear-whatsapp-form";
import { sendWhatsAppTestReply } from "./actions";
import "./conversations.css";

type Entry = { id: number; agent_id: string; conversation_id: string; role: string; content: string; created_at: string; message_total: number; next_cursor: string | null };
export default async function Conversations({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string; before?: string }> }) {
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
  const before = typeof state.before === "string" && /^[1-9]\d{0,17}$/.test(state.before) ? state.before : null;
  const [{ data: messages, error }, { data: agents }] = await Promise.all([
    supabase.rpc("list_sandbox_conversation_page", { target_workspace: id, before_id: before }),
    supabase.from("hotel_agents").select("id,name").eq("workspace_id", id),
  ]);
  const { data: whatsappMessages, error: whatsappError } = ["owner", "admin"].includes(membership.role)
    ? await supabase.from("whatsapp_test_messages").select("id,sender,content,received_at,direction").eq("workspace_id", id).neq("phone_number_id", "123456123").order("id", { ascending: false }).limit(50)
    : { data: [], error: null };
  const conversationIds = Array.from(new Set((messages || []).map((entry: Entry) => entry.conversation_id)));
  const { data: flags, error: flagsError } = conversationIds.length ? await supabase.from("sandbox_conversation_flags").select("conversation_id,needs_followup,internal_note").eq("workspace_id", id).in("conversation_id", conversationIds) : { data: [], error: null };
  const groups = new Map<string, Entry[]>();
  for (const entry of (messages || []) as Entry[]) { const group = groups.get(entry.conversation_id) || []; group.push(entry); groups.set(entry.conversation_id, group); }
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content"><Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Your agents</Link><header className="conversation-hero"><p className="eyebrow">SANDBOX PREVIEW</p><h1>Test conversations<span>.</span></h1><p className="workspace-lede">Recent messages from the sandbox website widget for {workspace.name}. Private agent tests are not saved here.</p></header>
      <p className="workspace-notice">Use sample information. Sandbox messages are saved for workspace managers until deleted. Each page shows up to 10 conversations and the latest 100 messages in each. Search and filters apply to this page.</p>
      <p><Link className="workspace-secondary-action" href={`/workspace/${id}/privacy`}>How sandbox data is handled →</Link></p>
      <section className="workspace-create-card"><h2>WhatsApp test messages</h2><p>Messages from your connected test number appear here. Replies are sent through WhatsApp and are available within 23 hours of an incoming message.</p>{state.status === "whatsapp_sent" && <p role="status">Reply sent to WhatsApp.</p>}{state.status === "whatsapp_sent_unsaved" && <p role="alert">WhatsApp accepted the reply, but it could not be saved here. Check WhatsApp before sending again.</p>}{state.status === "whatsapp_error" && <p role="alert">The reply could not be confirmed. Check WhatsApp before trying again.</p>}{whatsappError ? <p>WhatsApp test messages are not available yet.</p> : whatsappMessages?.length ? whatsappMessages.map(message => <div className="conversation-message conversation-message-visitor" key={message.id}><strong>WhatsApp · {message.sender} · {message.direction === "outgoing" ? "Your reply" : "Incoming"}</strong><p>{message.content}</p><small>{new Date(message.received_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</small>{message.direction === "incoming" && <form action={sendWhatsAppTestReply} className="conversation-note"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="message_id" value={message.id} /><label htmlFor={`whatsapp-reply-${message.id}`}>Reply on WhatsApp</label><textarea id={`whatsapp-reply-${message.id}`} name="reply" maxLength={1000} rows={2} required /><button className="workspace-action" type="submit">Send test reply</button></form>}<ClearWhatsAppForm workspaceId={id} messageId={String(message.id)} /></div>) : <p>No WhatsApp test messages yet.</p>}</section>
      {state.status === "cleared" && <p className="workspace-notice" role="status">Test conversation deleted.</p>}{state.status === "error" && <p className="workspace-error" role="alert">Couldn’t delete that conversation.</p>}
      {state.status === "followup_saved" && <p className="workspace-notice" role="status">Follow-up status updated.</p>}{state.status === "followup_error" && <p className="workspace-error" role="alert">Couldn’t update follow-up status.</p>}
      {state.status === "note_saved" && <p className="workspace-notice" role="status">Internal note saved.</p>}{state.status === "note_error" && <p className="workspace-error" role="alert">Couldn’t save the internal note.</p>}
      {state.status === "reply_saved" && <p className="workspace-notice" role="status">Sandbox reply saved. It can be checked in the same open test chat.</p>}{state.status === "reply_error" && <p className="workspace-error" role="alert">Couldn’t save the sandbox reply.</p>}
      {flagsError && <p className="workspace-error" role="alert">Follow-up status is unavailable. Test conversations are still shown below.</p>}
      {state.status === "whatsapp_deleted" && <p className="workspace-notice" role="status">WhatsApp test message deleted.</p>}{state.status === "whatsapp_delete_error" && <p className="workspace-error" role="alert">Couldn’t delete the WhatsApp test message.</p>}
      {error ? <p className="workspace-error" role="alert">Couldn’t load test conversations.</p> : groups.size ? <ConversationList workspaceId={id} canEditAgent={["owner", "admin"].includes(membership.role)} followupAvailable={!flagsError} conversations={Array.from(groups.entries()).map(([conversationId, entries]) => ({ id: conversationId, agentId: entries[0].agent_id, agentName: agents?.find(agent => agent.id === entries[0].agent_id)?.name || "Agent", needsFollowup: Boolean(flags?.find(flag => flag.conversation_id === conversationId)?.needs_followup), internalNote: flags?.find(flag => flag.conversation_id === conversationId)?.internal_note || "", truncated: Number(entries[0].message_total) > entries.length, entries }))} /> : <section className="workspace-create-card"><h2>{before ? "No more conversations" : "No test conversations yet"}</h2><p>{before ? "Return to the latest conversations." : "Try the sandbox website widget to see its messages here."}</p><Link className="workspace-action" href={before ? `/workspace/${id}/conversations` : `/workspace/${id}/demos`}>{before ? "Latest conversations →" : "Test an agent →"}</Link></section>}
      {!error && <nav aria-label="Conversation pages" className="conversation-pagination">{before && <Link href={`/workspace/${id}/conversations`}>← Latest conversations</Link>}{messages?.[0]?.next_cursor && <Link href={`/workspace/${id}/conversations?before=${encodeURIComponent(messages[0].next_cursor)}`}>Older conversations →</Link>}</nav>}
    </section>
  </main>;
}

