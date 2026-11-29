export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAgent } from "./actions";
import { AgentTest } from "./agent-test";

export default async function HotelAgents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: membership, error: membershipError }, { data: workspace, error: workspaceError }, state] = await Promise.all([
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    searchParams,
  ]);
  if (membershipError || workspaceError) throw new Error("Unable to load workspace");
  if (!membership || !workspace) notFound();
  const { data: agents, error } = await supabase.from("hotel_agents").select("id,name,job,created_at").eq("workspace_id", id).order("created_at", { ascending: false });
  const editable = ["owner", "admin"].includes(membership.role);
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content agent-studio">
      <Link className="agent-breadcrumb" href={`/workspace/${id}`}>← {workspace.name}</Link>
      <div className="agent-heading">
        <div><p className="agent-overline"><span aria-hidden="true">✦</span> YOUR AGENT STUDIO</p>
          <h1>Meet your agents<span className="agent-heading-dot">.</span></h1>
          <p>Build your hotel team’s AI assistants in one place.</p></div>
        {editable && !error && <a className="agent-create-link" href="#create-agent"><span aria-hidden="true">＋</span> Create agent</a>}
      </div>
      <div className="agent-summary" aria-label="Agent Studio overview">
        <div><span className="agent-summary-icon" aria-hidden="true">✧</span><span><strong>{error ? "—" : agents?.length ?? 0}</strong><small>Saved agents</small></span></div>
        <div><span className="agent-summary-icon" aria-hidden="true">◌</span><span><strong>Free demo</strong><small>Sample replies</small></span></div>
        <div><span className="agent-summary-icon" aria-hidden="true">⌂</span><span><strong>{workspace.name}</strong><small>Hotel workspace</small></span></div>
      </div>
      {state.status === "created" && <p className="workspace-notice" role="status">Agent configuration saved.</p>}
      {state.status === "limit" && <p className="workspace-error" role="alert">You have reached the agent limit for your plan.</p>}
      {state.status === "plan" && <p className="workspace-error" role="alert">An active test trial or subscription is needed to create agents.</p>}
      {state.status === "error" && <p className="workspace-error" role="alert">Couldn’t save the agent. Check your details and try again.</p>}
      {error ? <p className="workspace-error" role="alert">Agent Studio is not set up in this test database yet.</p> : <>
        <section className="agent-list-section" aria-labelledby="saved-agents-title"><div className="agent-section-heading"><div><h2 id="saved-agents-title">Your agents</h2><p>Manage and try your hotel assistants.</p></div><span className="agent-count">{agents?.length ?? 0} saved</span></div><div className="agent-card-grid">
          {agents?.length ? agents.map(agent => <article className="agent-saved-card" key={agent.id}><div className="agent-card-top"><span className="agent-avatar" aria-hidden="true">{agent.name.trim().charAt(0).toUpperCase() || "✦"}</span><span className="agent-status"><span aria-hidden="true">●</span> Demo</span></div><h3>{agent.name}</h3><p>{agent.job}</p><div className="agent-card-divider"/><AgentTest agentId={agent.id} agentName={agent.name} /></article>) : <div className="agent-empty"><strong>Your first agent starts here</strong><p>Give your assistant a name and a job below.</p></div>}
        </div></section>
        {editable ? <section id="create-agent" className="agent-create-section"><div className="agent-section-heading"><div><p className="agent-overline">GET STARTED</p><h2>Create an agent</h2><p>Give your assistant a name, role and instructions.</p></div></div>
          <form action={createAgent} className="workspace-create-form">
            <input type="hidden" name="workspace_id" value={id} />
            <label htmlFor="agent-name">Agent name</label><input id="agent-name" name="name" maxLength={80} required placeholder="For example, Guest Assistant" />
            <label htmlFor="agent-job">What will it do?</label><input id="agent-job" name="job" maxLength={120} required placeholder="For example, answer guest questions" />
            <label htmlFor="agent-instructions">Instructions</label><textarea id="agent-instructions" name="instructions" maxLength={4000} required rows={5} placeholder="For example, be friendly and direct guests to staff when unsure." />
            <button className="workspace-action" type="submit">Save agent</button>
          </form></section> : <p>Only workspace owners and admins can create agents.</p>}
      </>}
    </section>
  </main>;
}

