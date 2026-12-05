export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function Deploy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: workspace }, { data: member }] = await Promise.all([
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!workspace || !member || !["owner", "admin", "executive_housekeeper", "reception"].includes(member.role)) notFound();
  const { data: agents, error } = await supabase.from("hotel_agents").select("id,name,job").eq("workspace_id", id).order("created_at", { ascending: false });
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header><section className="workspace-content agent-studio">
    <Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Your agents</Link><p className="agent-overline">SANDBOX DEPLOYMENT</p><h1>Deploy an agent</h1><p className="workspace-lede">Choose an agent to set up and test website chat. This is a sandbox; live websites and other channels are still being built.</p>
    {error ? <p className="workspace-error" role="alert">Couldn’t load your agents.</p> : agents?.length ? <div className="agent-card-grid">{agents.map(agent => <section key={agent.id} className="workspace-create-card"><h2>{agent.name}</h2><p>{agent.job}</p><Link className="workspace-action" href={`/workspace/${id}/agents/${agent.id}/website`}>Open website chat setup →</Link></section>)}</div> : <section className="workspace-create-card"><h2>No agents yet</h2><p>Create an agent first to test website chat.</p><Link className="workspace-action" href={`/workspace/${id}/agents#create-agent`}>Create an agent →</Link></section>}
  </section></main>;
}

