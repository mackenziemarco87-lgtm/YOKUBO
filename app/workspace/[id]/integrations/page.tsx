export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CreatorTopbar } from "../agents/creator-icons";
import { ConnectionIcon } from "./connection-icons";
import "./integrations.css";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const upcoming = [
  { title: "WhatsApp", className: "whatsapp", description: "Help customers from a business WhatsApp number.", detail: "Meta business setup and a WhatsApp connection are still being built." },
  { title: "Instagram", className: "instagram", description: "Bring Instagram messages into your workspace.", detail: "Instagram account connection and messaging are still being built." },
  { title: "Email", className: "email", description: "Manage customer emails alongside your conversations.", detail: "Mailbox connection and sending are still being built." },
  { title: "Google Sheets", className: "sheets", description: "Use a spreadsheet with your business workflows.", detail: "Google account connection and spreadsheet actions are still being built." },
];

export default async function Integrations({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: workspace }, { data: member }] = await Promise.all([
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!workspace || !member || !["owner", "admin", "executive_housekeeper", "reception"].includes(member.role)) notFound();
  return <main className="workspace-page"><CreatorTopbar email={user.email} /><section className="workspace-content integrations-page"><Link className="agent-breadcrumb" href={`/workspace/${id}`}>← {workspace.name}</Link><header className="integrations-hero"><p className="integrations-kicker">YOUR CHANNELS & TOOLS</p><h1>Connections</h1><p>View available connections and their setup status.</p></header><p className="workspace-notice">YOKUBO is in sandbox testing. Website chat is a test; other connections are not available yet.</p><div className="integrations-grid"><section className="integration-card website"><div className="integration-card-top"><span className="integration-mark"><ConnectionIcon name="website" /></span><span className="integration-status">SANDBOX TEST</span></div><h2>Website chat</h2><p>Preview your assistant and test it on a website you control.</p><p className="integration-detail">Choose an agent to open its sandbox setup. This is not a live customer installation.</p><Link href={`/workspace/${id}/deploy`}>Open website setup →</Link></section>{upcoming.map(item => <section className={`integration-card ${item.className}`} key={item.title}><div className="integration-card-top"><span className="integration-mark"><ConnectionIcon name={item.className} /></span><span className="integration-status upcoming">NOT CONNECTED</span></div><h2>{item.title}</h2><p>{item.description}</p><p className="integration-detail">{item.detail}</p><span className="integration-coming">Coming later</span></section>)}</div><p className="integrations-footer">Messages from channels other than the sandbox website chat are not sent or received by YOKUBO yet.</p></section></main>;
}

