export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CreatorIcon, CreatorTopbar } from "../agents/creator-icons";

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
  const { data: agents, error } = await supabase.from("hotel_agents").select("id,name,job").eq("workspace_id", id).order("created_at", { ascending: false });
  return <main className="workspace-page">
    <CreatorTopbar email={user.email} />
    <section className="workspace-content agent-studio">
      <Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Your agents</Link>
      <header className="creator-tool-hero creator-tool-hero-ai"><div><p className="agent-overline">TEST YOUR ASSISTANTS · {workspace.name}</p><h1>Bring your ideas to life<span className="agent-heading-dot">.</span></h1><p>Try a conversation, explore your website chat, and see your assistant in action.</p></div><div className="creator-tool-hero-mark"><CreatorIcon name="ai" /></div></header>
      <div className="creator-deploy-intro"><div><h2>Choose how to test</h2><p>Pick an agent and open a test in its own space.</p></div><span className="creator-status-pill">Sandbox testing</span></div>
      {error ? <p className="workspace-error" role="alert">Couldn’t load your agents. Please try again.</p> : agents?.length ? <div className="agent-card-grid">{agents.map(agent => <article className="agent-saved-card creator-test-agent" key={agent.id}><div className="agent-card-top"><span className="agent-avatar" aria-hidden="true">{agent.name.trim().charAt(0).toUpperCase() || "✦"}</span><span className="creator-status-pill">Test only</span></div><h2>{agent.name}</h2><p>{agent.job}</p><div className="agent-tool-links"><Link className="agent-tool-link agent-tool-ai creator-test-option" href={`/workspace/${id}/agents/${agent.id}/ai`}><span><CreatorIcon name="ai" /></span><strong>Test with AI</strong><small>Ask questions using your business information.</small><b>Open test →</b></Link><Link className="agent-tool-link agent-tool-website creator-test-option" href={`/workspace/${id}/agents/${agent.id}/website`}><span><CreatorIcon name="website" /></span><strong>Website chat</strong><small>Preview and set up your sandbox chat.</small><b>Open preview →</b></Link><Link className="agent-tool-link agent-tool-demo creator-test-option" href={`/workspace/${id}/agents/${agent.id}/demo`}><span><CreatorIcon name="demo" /></span><strong>Free demo chat</strong><small>Try prepared replies without using AI credits.</small><b>Open demo →</b></Link></div></article>)}</div> : <section className="agent-empty"><strong>No agents yet</strong><p>Create an agent first, then come back to test it.</p><Link className="workspace-action" href={`/workspace/${id}/agents#create-agent`}>Create an agent →</Link></section>}
    </section>
  </main>;
}

