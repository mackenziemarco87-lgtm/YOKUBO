export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "../../platform-tools.css";
export default async function Branding({ params }: { params: Promise<{id:string}> }) {
  const { id } = await params; const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { data: agents, error } = await db.from("hotel_agents").select("id,name,website_business_name,website_color").eq("workspace_id",id).order("name");
  return <main className="platform-tool"><p className="tool-eyebrow">YOUR BUSINESS IDENTITY</p><h1>Brand your chat.</h1><p>Choose an agent to adjust the business name, welcome message and colour shown in its website chat preview.</p><p className="tool-notice">These are sandbox website-chat settings. Custom domains, logo uploads and white-label publishing are not connected yet.</p>{error ? <section className="tool-card"><h2>Branding unavailable</h2><p>Check your workspace access and try again.</p></section> : agents?.length ? <div className="tool-grid">{agents.map(agent=><section className="tool-card" key={agent.id}><p className="tool-eyebrow">WEBSITE CHAT</p><h2>{agent.name}</h2><p>{agent.website_business_name || "Business name not set"}</p><Link href={`/workspace/${id}/agents/${agent.id}/website`}>Customize chat →</Link></section>)}</div> : <section className="tool-card"><h2>Create an agent first</h2><p>Once you have an agent, its chat appearance can be customized here.</p><Link href={`/workspace/${id}/agents`}>Go to AI agents →</Link></section>}</main>;
}
