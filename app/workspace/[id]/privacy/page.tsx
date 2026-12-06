export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "./privacy.css";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function SandboxPrivacy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const [{ data: member }, { data: workspace }] = await Promise.all([
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
  ]);
  if (!member || !workspace || !["owner", "admin", "executive_housekeeper", "reception"].includes(member.role)) notFound();
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header><section className="workspace-content privacy-page"><Link className="agent-breadcrumb" href={`/workspace/${id}/conversations`}>← Test conversations</Link><header className="privacy-hero"><p className="eyebrow">SANDBOX PRIVACY</p><h1>Understand your test data<span>.</span></h1><p>How website-chat tests work in {workspace.name}.</p></header><p className="workspace-notice">Use sample information only. The sandbox is not ready for real customer data.</p><div className="privacy-grid"><section className="privacy-card"><span>01</span><h2>What is saved</h2><p>Successful website test exchanges, sandbox team replies, follow-up marks and internal notes can be saved in the test workspace. Closing the chat does not delete saved messages.</p></section><section className="privacy-card"><span>02</span><h2>Who can review it</h2><p>Workspace owners, admins, executive housekeepers and reception roles can access the test conversation inbox under the current permissions. Other workspace roles cannot.</p></section><section className="privacy-card"><span>03</span><h2>AI provider</h2><p>When you send an AI test message, the question, recent chat context and agent instructions and business information are sent to the configured AI provider. Avoid sensitive or real customer information.</p></section><section className="privacy-card"><span>04</span><h2>Delete a test chat</h2><p>Open the test inbox, expand a conversation and select Delete test conversation. The confirmation explains that deletion cannot be undone. Saved conversations remain until deleted; automatic expiry is not configured.</p><Link href={`/workspace/${id}/conversations`}>Open test conversations →</Link></section></div><p className="privacy-footnote">This page describes the sandbox, not a finished privacy policy or live-customer data handling.</p></section></main>;
}

