export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateAgent, updateAgentKnowledge } from "../../actions";
import { AgentTest } from "../../agent-test";

const titles: Record<string, string> = { edit: "Edit agent", knowledge: "Business information", ai: "Test with AI", website: "Website chat", demo: "Free demo chat" };
const descriptions: Record<string, string> = { edit: "Shape your assistant’s role, voice and instructions.", knowledge: "Give your assistant the facts it needs to answer with confidence.", ai: "Start a private conversation and see how your assistant responds.", website: "Design your chat and explore how it could appear on a website.", demo: "Explore a sample conversation without using AI credits." };
const tips: Record<string, string[]> = { edit: ["Choose a clear, memorable name.", "Describe the questions your agent should handle.", "Explain its tone and when to direct people to the business."], knowledge: ["Add services, prices and opening hours when known.", "Include relevant policies and contact details.", "Keep information current and avoid private data."], ai: ["Try questions a customer might actually ask.", "Check the answer against your business information.", "Update the instructions or facts if a reply needs work."], website: ["Choose a business name and welcome message.", "Preview your chat before sharing it.", "Website installation is currently a sandbox test."], demo: ["Try a question about prices or opening hours.", "The free demo uses prepared replies.", "Use Test with AI to try your own business information."] };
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
    <section className="workspace-content agent-studio creator-tool-workspace"><Link className="agent-breadcrumb" href={`/workspace/${id}/agents`}>← Back to agents</Link>
      <header className={`creator-tool-hero creator-tool-hero-${tool}`}><div><p className="agent-overline">{workspace.name} · {agent.name}</p><h1>{titles[tool]}<span className="agent-heading-dot">.</span></h1><p>{descriptions[tool]}</p></div><div className="creator-tool-hero-mark" aria-hidden="true">{tool === "edit" ? "✎" : tool === "knowledge" ? "✦" : tool === "ai" ? "◈" : tool === "website" ? "⌘" : "♡"}</div></header>
      <nav className="creator-tool-nav" aria-label="Agent tools">{Object.entries(titles).filter(([key]) => !((key === "edit" || key === "knowledge") && !editable) && !((key === "ai" || key === "website") && !["owner", "admin", "executive_housekeeper", "reception"].includes(member.role))).map(([key, title]) => <Link key={key} href={`/workspace/${id}/agents/${agent.id}/${key}`} className={tool === key ? "is-active" : ""} aria-current={tool === key ? "page" : undefined}>{title}</Link>)}</nav>
      <div className="creator-tool-layout"><section className="workspace-create-card agent-tool-page">
        {tool === "edit" && <form action={updateAgent} className="workspace-create-form"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="agent_id" value={agent.id} /><label htmlFor="agent-name">Agent name</label><input id="agent-name" name="name" defaultValue={agent.name} maxLength={80} required /><label htmlFor="agent-role">Role</label><input id="agent-role" name="job" defaultValue={agent.job} maxLength={120} required /><label htmlFor="agent-instructions">Instructions</label><textarea id="agent-instructions" name="instructions" defaultValue={agent.instructions} maxLength={4000} rows={7} required /><button className="workspace-action" type="submit">Save changes</button></form>}
        {tool === "knowledge" && <><p>Add the business’s services, opening hours, policies and other facts for the AI to use.</p><form action={updateAgentKnowledge} className="workspace-create-form"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="agent_id" value={agent.id} /><label htmlFor="agent-knowledge">Business information</label><textarea id="agent-knowledge" name="knowledge" defaultValue={agent.knowledge} maxLength={12000} rows={12} /><button className="workspace-action" type="submit">Save information</button></form></>}
        {(tool === "ai" || tool === "website" || tool === "demo") && <AgentTest agentId={agent.id} agentName={agent.name} workspaceId={id} editable={editable} websiteSettings={{ businessName: agent.website_business_name, greeting: agent.website_greeting, color: agent.website_color, origin: agent.website_origin }} mode={tool} />}
      </section><aside className="creator-tool-guide"><span className="creator-tool-guide-icon" aria-hidden="true">✦</span><p className="agent-overline">CREATOR GUIDE</p><h2>{tool === "website" ? "From preview to setup" : "Make it yours"}</h2><p>A few helpful steps for {agent.name}.</p><ol>{tips[tool].map((tip, index) => <li key={tip}><span>{String(index + 1).padStart(2, "0")}</span><p>{tip}</p></li>)}</ol><Link href={`/workspace/${id}/agents`}>View all agent tools →</Link></aside></div>
    </section></main>;
}

