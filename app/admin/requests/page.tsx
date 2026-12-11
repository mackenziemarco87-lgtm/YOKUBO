export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateRequest } from "./actions";
import "../subscriptions/subscriptions.css";
type Item = { id: number; email: string | null; kind: string; subject: string; body: string; status: string; created_at: string };
export default async function Requests({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { result } = await searchParams; const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/sign-in");
  const { data, error } = await db.rpc("admin_platform_test_requests"); const requests = (data ?? []) as Item[];
  return <main className="admin-page"><header className="admin-top"><Link href="/admin/subscriptions">← Subscriptions</Link><span>Owner overview</span></header><section className="admin-content"><p className="admin-eyebrow">YOKUBO ADMIN · SANDBOX</p><h1>Support inbox<span>.</span></h1><p className="admin-intro">Review test support and feedback requests. Status changes do not send a reply or notification.</p>{result === "saved" && <p role="status">Status saved.</p>}{result === "error" && <p role="alert">Couldn’t update the status.</p>}{error ? <section className="admin-panel"><h2>Inbox unavailable</h2><p>The test database setup may still be needed, or this account may not be a platform administrator.</p></section> : <section className="admin-panel"><h2>Requests</h2><p>Showing up to 200 most recent requests.</p>{requests.length ? requests.map(item => <article className="admin-panel" key={item.id} style={{marginTop:"1rem"}}><strong>{item.kind.toUpperCase()} · {item.subject}</strong><p>{item.email ?? "Email unavailable"} · {new Date(item.created_at).toLocaleString("en-GB", {timeZone:"UTC"})} UTC</p><p style={{whiteSpace:"pre-wrap"}}>{item.body}</p><form action={updateRequest} className="admin-filters"><input type="hidden" name="id" value={item.id} /><label>Status<select name="status" defaultValue={item.status}><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label><button type="submit">Update status</button></form></article>) : <p>No test requests yet.</p>}</section>}</section></main>;
}
