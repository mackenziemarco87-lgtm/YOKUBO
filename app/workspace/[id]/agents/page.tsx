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
    <section className="workspace-content">
      <Link className="workspace-back" href={`/workspace/${id}`}>← {workspace.name}</Link>
      <p className="eyebrow">AGENT STUDIO · TEST PREVIEW</p>
      <h1>Your AI agents</h1>
      <p className="workspace-lede">Create an agent for {workspace.name} and try the free sample chat. Live AI replies and channel connections are coming later.</p>
      {state.status === "created" && <p className="workspace-notice" role="status">Agent configuration saved.</p>}
      {state.status === "limit" && <p className="workspace-error" role="alert">You have reached the agent limit for your plan.</p>}
      {state.status === "plan" && <p className="workspace-error" role="alert">An active test trial or subscription is needed to create agents.</p>}
      {state.status === "error" && <p className="workspace-error" role="alert">Couldn’t save the agent. Check your details and try again.</p>}
      {error ? <p className="workspace-error" role="alert">Agent Studio is not set up in this test database yet.</p> : <>
        <section className="workspace-create-card"><h2>Saved agents</h2><div className="workspace-list">
          {agents?.length ? agents.map(agent => <div className="agent-saved-card" key={agent.id}><h2>{agent.name}</h2><p>{agent.job}</p><AgentTest agentId={agent.id} agentName={agent.name} /></div>) : <p>No agents yet. Create your first agent below.</p>}
        </div></section>
        {editable ? <section className="workspace-create-card"><h2>Create an agent</h2>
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

