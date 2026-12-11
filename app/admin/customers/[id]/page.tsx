export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveNote } from "./actions";
import "../../subscriptions/subscriptions.css";

type Detail = { email: string | null; created_at: string; note: string; subscriptions: Array<{ price_id: string; status: string; period_end: string | null; trial_end: string | null; updated_at: string }> };
const plans: Record<string, string> = { sandbox_free_trial: "Free trial", price_1UgAJMBuFp984TxnNQJI9Jn7: "Pro", price_1UgAMGBuFp984TxniKRD3wxh: "Premium", price_1UjOQXBuFp984Txnyd7RKGKZ: "Hotel" };
function date(value: string | null) { return value ? new Date(value).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : "—"; }
export default async function CustomerDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ note?: string }> }) {
  const { id } = await params; const state = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/sign-in");
  const { data, error } = await supabase.rpc("admin_test_customer_detail", { target_customer: id });
  const customer = data as Detail | null;
  return <main className="admin-page"><header className="admin-top"><Link href="/admin/customers">← Customers</Link><span>Owner overview</span></header><section className="admin-content"><p className="admin-eyebrow">SANDBOX CUSTOMER</p>{error || !customer ? <section className="admin-panel"><h1>Customer unavailable</h1><p>Check your administrator access and sandbox setup.</p></section> : <><h1>{customer.email ?? "Customer"}<span>.</span></h1><p className="admin-intro">Account created {date(customer.created_at)} · Test data only</p><section className="admin-panel"><h2>Subscription history</h2><p>These are recorded subscription states, not a payment history. Stripe remains the source of truth.</p>{customer.subscriptions.length ? <div className="admin-table-wrap"><table><thead><tr><th>Plan</th><th>Status</th><th>Period / trial ends</th><th>Updated</th></tr></thead><tbody>{customer.subscriptions.map((sub, i) => <tr key={i}><td>{plans[sub.price_id] ?? "Other plan"}</td><td>{sub.status}</td><td>{date(sub.trial_end ?? sub.period_end)}</td><td>{date(sub.updated_at)}</td></tr>)}</tbody></table></div> : <p>No subscriptions recorded.</p>}</section><section className="admin-panel" style={{marginTop:"1.5rem"}}><h2>Private support note</h2><p>Visible to platform administrators only. Use sample information in this sandbox.</p>{state.note === "saved" && <p role="status">Note saved.</p>}{state.note === "error" && <p role="alert">Couldn’t save the note. Please try again.</p>}<form action={saveNote} className="admin-note-form"><input type="hidden" name="customer_id" value={id} /><label htmlFor="note">Support note</label><textarea id="note" name="note" maxLength={4000} defaultValue={customer.note} /><button type="submit">Save note</button></form></section></>}</section></main>;
}
