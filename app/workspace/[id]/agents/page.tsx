export const dynamic = "force-dynamic";
import Link from "next/link";
import { UiIcon } from "../../ui-icon";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAgent } from "./actions";
import "./creator-journey.css";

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
  if (membership.role === "maintenance") notFound();
  const { data: agents, error } = await supabase.from("hotel_agents").select("id,name,job,instructions,knowledge,website_business_name,website_greeting,website_color,website_origin,created_at").eq("workspace_id", id).order("created_at", { ascending: false });
  const editable = ["owner", "admin"].includes(membership.role);
  const canTest = ["owner", "admin", "executive_housekeeper", "reception"].includes(membership.role);
  return <main className="workspace-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content agent-studio">
      <Link className="agent-breadcrumb" href={`/workspace/${id}`}>← {workspace.name}</Link>
      <div className="agent-heading">
        <div><p className="agent-overline"><span aria-hidden="true"><UiIcon name="agents" /></span> YOUR AGENT STUDIO</p>
          <h1>Your agent workspace<span className="agent-heading-dot">.</span></h1>
          <p>Build assistants for any business, add their knowledge, and test how they respond.</p></div>
        {editable && !error && <a className="agent-create-link" href="#create-agent"><span aria-hidden="true">＋</span> Create agent</a>}
      </div>
      <div className="agent-summary" aria-label="Agent Studio overview">
        <div><span className="agent-summary-icon" aria-hidden="true"><UiIcon name="agents" /></span><span><strong>{error ? "—" : agents?.length ?? 0}</strong><small>Saved agents</small></span></div>
        <div><span className="agent-summary-icon" aria-hidden="true"><UiIcon name="message" /></span><span><strong>Test chat</strong><small>Try your agent</small></span></div>
        <div><span className="agent-summary-icon" aria-hidden="true"><UiIcon name="building" /></span><span><strong>{workspace.name}</strong><small>Workspace</small></span></div>
      </div>
      <section className="creator-next" aria-label="Getting started">
        <div><p className="agent-overline">YOUR CREATOR WORKFLOW</p><h2>From idea to assistant</h2><p>Follow the steps on each agent below: create, teach, test, preview and review.</p></div>
        <ol><li><span>01</span><strong>Create</strong><small>Choose a name and role</small></li><li><span>02</span><strong>Teach</strong><small>Add business information</small></li><li><span>03</span><strong>Test</strong><small>Try a conversation</small></li></ol>
      </section>
      {state.status === "created" && <p className="workspace-notice" role="status">Agent configuration saved.</p>}
      {state.status === "updated" && <p className="workspace-notice" role="status">Agent changes saved.</p>}
      {state.status === "knowledge" && <p className="workspace-notice" role="status">Business information saved.</p>}
      {state.status === "limit" && <p className="workspace-error" role="alert">You have reached the agent limit for your plan.</p>}
      {state.status === "plan" && <p className="workspace-error" role="alert">An active test trial or subscription is needed to create agents.</p>}
      {state.status === "error" && <p className="workspace-error" role="alert">Couldn’t save the agent. Check your details and try again.</p>}
      {error ? <p className="workspace-error" role="alert">Agent Studio is not set up in this test database yet.</p> : <>
        <section id="your-agents" className="agent-list-section" aria-labelledby="saved-agents-title"><div className="agent-section-heading"><div><h2 id="saved-agents-title">Your agents</h2><p>Open an agent below to edit its details, add knowledge, or start a test.</p></div><span className="agent-count">{agents?.length ?? 0} saved</span></div><div className="agent-card-grid">
          {agents?.length ? agents.map(agent => <article className="agent-saved-card" key={agent.id}><div className="agent-card-top"><span className="agent-avatar" aria-hidden="true">{agent.name.trim().charAt(0).toUpperCase() || "✦"}</span><span className="agent-status"><span aria-hidden="true">●</span> Test only</span></div><h3>{agent.name}</h3><p>{agent.job}</p><p className="creator-channel-status">Channels not connected yet</p><section className="creator-journey" aria-label={`Setup steps for ${agent.name}`}><div className="creator-journey-heading"><div><p className="agent-overline">YOUR SETUP GUIDE</p><h4>Bring your agent to life</h4></div><span>Sandbox</span></div><ol><li><span className="journey-number">✓</span><div><strong>Create your agent</strong><small>Agent details saved</small></div>{editable && <Link href={`/workspace/${id}/agents/${agent.id}/edit`}>Edit</Link>}</li><li><span className="journey-number">02</span><div><strong>Teach your agent</strong><small>{agent.knowledge?.trim() ? "Business information saved" : "Add business information"}</small></div>{editable && <Link href={`/workspace/${id}/agents/${agent.id}/knowledge`}>{agent.knowledge?.trim() ? "Review" : "Add"}</Link>}</li>{canTest && <><li><span className="journey-number">03</span><div><strong>Test the answers</strong><small>Ask a real customer question</small></div><Link href={`/workspace/${id}/agents/${agent.id}/ai`}>Test</Link></li><li><span className="journey-number">04</span><div><strong>Preview website chat</strong><small>Try the sandbox widget</small></div><Link href={`/workspace/${id}/agents/${agent.id}/website`}>Preview</Link></li><li><span className="journey-number">05</span><div><strong>Review conversations</strong><small>See saved website test messages</small></div><Link href={`/workspace/${id}/conversations`}>View</Link></li></>}</ol></section><div className="agent-card-divider"/><div className="agent-tool-links">{editable && <><Link className="agent-tool-link agent-tool-edit" href={`/workspace/${id}/agents/${agent.id}/edit`}><strong>Edit agent</strong><small>Update name, role and instructions</small></Link><Link className="agent-tool-link agent-tool-knowledge" href={`/workspace/${id}/agents/${agent.id}/knowledge`}><strong>Business information</strong><small>Add facts about the business</small></Link></>}{canTest && <><Link className="agent-tool-link agent-tool-ai" href={`/workspace/${id}/agents/${agent.id}/ai`}><strong>Test with AI</strong><small>Try a real AI conversation</small></Link><Link className="agent-tool-link agent-tool-website" href={`/workspace/${id}/agents/${agent.id}/website`}><strong>Website chat</strong><small>Preview and set up sandbox chat</small></Link></>}<Link className="agent-tool-link agent-tool-demo" href={`/workspace/${id}/agents/${agent.id}/demo`}><strong>Free demo chat</strong><small>Try prepared replies for free</small></Link></div></article>) : <div className="agent-empty"><strong>Your first agent starts here</strong><p>Give your assistant a name and a job below.</p></div>}
        </div></section>
        {editable ? <section id="create-agent" className="agent-create-section" aria-labelledby="create-agent-title">
          <div className="agent-form-intro">
            <span className="agent-form-emblem" aria-hidden="true"><UiIcon name="agents" /></span>
            <div><p className="agent-overline">YOUR NEXT ASSISTANT</p><h2 id="create-agent-title">Create an agent</h2><p>Start with the basics. Give your assistant a name and a purpose.</p></div>
          </div>
          <form action={createAgent} className="agent-builder-form">
            <input type="hidden" name="workspace_id" value={id} />
            <div className="agent-builder-row">
              <div className="agent-field"><label htmlFor="agent-name"><span aria-hidden="true">01</span> Agent name</label><p id="agent-name-help">What should your team call it?</p><input id="agent-name" name="name" maxLength={80} required placeholder="e.g. Customer Support" aria-describedby="agent-name-help" /></div>
              <div className="agent-field"><label htmlFor="agent-job"><span aria-hidden="true">02</span> Its role</label><p id="agent-job-help">What will this agent help with?</p><input id="agent-job" name="job" maxLength={120} required placeholder="e.g. Answer customer questions" aria-describedby="agent-job-help" /></div>
            </div>
            <div className="agent-field agent-instructions-field"><label htmlFor="agent-instructions"><span aria-hidden="true">03</span> Instructions</label><p id="agent-instructions-help">Describe how it should speak and when it should ask a person for help.</p><textarea id="agent-instructions" name="instructions" maxLength={4000} required rows={5} placeholder="e.g. Be friendly, keep answers clear and refer difficult requests to the support team." aria-describedby="agent-instructions-help" /><span className="agent-field-limit">Up to 4,000 characters</span></div>
            <div className="agent-form-footer"><button className="agent-save-button" type="submit"><span aria-hidden="true"><UiIcon name="save" /></span> Save agent <span aria-hidden="true"><UiIcon name="arrow" /></span></button><p>Saved to {workspace.name}. You can add business information and test it after saving.</p></div>
          </form></section> : <p>Only workspace owners and admins can create agents.</p>}
      </>}
    </section>
  </main>;
}

