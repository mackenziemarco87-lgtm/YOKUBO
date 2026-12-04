export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AgentTest } from "../agents/agent-test";

export default async function AgentDemos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: workspace, error: workspaceError }, { data: membership, error: membershipError }] = await Promise.all([
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (workspaceError || membershipError) throw new Error("Unable to load workspace");
  if (!workspace || !membership || !["owner", "admin", "executive_housekeeper", "reception"].includes(membership.role)) notFound();
  const { data: agents, error } = await supabase.from("hotel_agents").select("id,name,job,website_business_name,website_greeting,website_color,website_origin").eq("workspace_id", id).order("created_at", { ascending: false });
  const editable = ["owner", "admin"].includes(membership.role);
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content agent-studio">
      <Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Your agents</Link>
      <div className="agent-heading"><div><p className="agent-overline">TEST YOUR ASSISTANTS</p><h1>Test agents<span className="agent-heading-dot">.</span></h1><p>Try a conversation, preview website chat, and see how your assistant responds before sharing it.</p></div></div>
      {error ? <p className="workspace-error" role="alert">Couldn’t load your agents. Please try again.</p> : agents?.length ? <div className="agent-card-grid">{agents.map(agent => <article className="agent-saved-card" key={agent.id}><div className="agent-card-top"><span className="agent-avatar" aria-hidden="true">{agent.name.trim().charAt(0).toUpperCase() || "✦"}</span><span className="agent-status">Test only</span></div><h2>{agent.name}</h2><p>{agent.job}</p><div className="agent-card-divider"/><AgentTest agentId={agent.id} agentName={agent.name} workspaceId={id} editable={editable} websiteSettings={{ businessName: agent.website_business_name, greeting: agent.website_greeting, color: agent.website_color, origin: agent.website_origin }} /></article>)}</div> : <section className="agent-empty"><strong>No agents yet</strong><p>Create an agent first, then come back to test it.</p><Link className="workspace-action" href={`/workspace/${id}/agents#create-agent`}>Create an agent →</Link></section>}
    </section>
  </main>;
}

