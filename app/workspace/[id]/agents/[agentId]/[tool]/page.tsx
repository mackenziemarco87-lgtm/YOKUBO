export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateAgent, updateAgentKnowledge } from "../../actions";
import { AgentTest } from "../../agent-test";

const titles: Record<string, string> = { edit: "Edit agent", knowledge: "Business information", ai: "Test with AI", website: "Website chat", demo: "Free demo chat" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function AgentTool({ params }: { params: Promise<{ id: string; agentId: string; tool: string }> }) {
  const { id, agentId, tool } = await params;
  if (!uuid.test(id) || !uuid.test(agentId) || !Object.hasOwn(titles, tool)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: member }, { data: workspace }, { data: agent, error }] = await Promise.all([
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    supabase.from("hotel_agents").select("id,name,job,instructions,knowledge,website_business_name,website_greeting,website_color,website_origin").eq("workspace_id", id).eq("id", agentId).maybeSingle(),
  ]);
  if (error) throw new Error("Unable to load agent");
  if (!member || !workspace || !agent || member.role === "maintenance") notFound();
  const editable = ["owner", "admin"].includes(member.role);
  if ((tool === "edit" || tool === "knowledge") && !editable) notFound();
  if ((tool === "ai" || tool === "website") && !["owner", "admin", "executive_housekeeper", "reception"].includes(member.role)) notFound();
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content agent-studio"><Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Back to agents</Link><p className="agent-overline">{workspace.name} · {agent.name}</p><h1>{titles[tool]}</h1>
      <section className="workspace-create-card agent-tool-page">
        {tool === "edit" && <form action={updateAgent} className="workspace-create-form"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="agent_id" value={agent.id} /><label htmlFor="agent-name">Agent name</label><input id="agent-name" name="name" defaultValue={agent.name} maxLength={80} required /><label htmlFor="agent-role">Role</label><input id="agent-role" name="job" defaultValue={agent.job} maxLength={120} required /><label htmlFor="agent-instructions">Instructions</label><textarea id="agent-instructions" name="instructions" defaultValue={agent.instructions} maxLength={4000} rows={7} required /><button className="workspace-action" type="submit">Save changes</button></form>}
        {tool === "knowledge" && <><p>Add the business’s services, opening hours, policies and other facts for the AI to use.</p><form action={updateAgentKnowledge} className="workspace-create-form"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="agent_id" value={agent.id} /><label htmlFor="agent-knowledge">Business information</label><textarea id="agent-knowledge" name="knowledge" defaultValue={agent.knowledge} maxLength={12000} rows={12} /><button className="workspace-action" type="submit">Save information</button></form></>}
        {(tool === "ai" || tool === "website" || tool === "demo") && <AgentTest agentId={agent.id} agentName={agent.name} workspaceId={id} editable={editable} websiteSettings={{ businessName: agent.website_business_name, greeting: agent.website_greeting, color: agent.website_color, origin: agent.website_origin }} mode={tool} />}
      </section>
    </section></main>;
}

