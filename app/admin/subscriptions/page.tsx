export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "./subscriptions.css";

type Subscription = { account_email: string | null; plan_price_id: string; subscription_status: string; period_end: string | null; trial_ends: string | null; last_updated: string };
const plans: Record<string, string> = { sandbox_free_trial: "30-day free trial", price_1UgAJMBuFp984TxnNQJI9Jn7: "Pro", price_1UgAMGBuFp984TxniKRD3wxh: "Premium", price_1UjOQXBuFp984Txnyd7RKGKZ: "Hotel" };
function date(value: string | null) { return value ? new Date(value).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"; }

export default async function AdminSubscriptions() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data, error } = await supabase.rpc("admin_test_subscriptions");
  const rows = (data ?? []) as Subscription[];
  return <main className="admin-page"><header className="admin-top"><Link href="/workspace">← YOKUBO workspace</Link><span>Owner overview</span></header>
    <section className="admin-content"><p className="admin-eyebrow">YOKUBO ADMIN</p><h1>Subscriptions<span>.</span></h1>
      <p className="admin-intro">See the plans recorded for your customers in one place.</p>
      <p className="admin-notice">Test data only · These are sandbox subscriptions, not live payments. Stripe remains the source of truth.</p>
      {error ? <section className="admin-panel"><h2>Overview unavailable</h2><p>Access is restricted to approved platform administrators. If you are the owner, the database setup may still be needed.</p></section> : <section className="admin-panel"><div className="admin-panel-heading"><div><h2>Recorded subscriptions</h2><p>Showing up to 200 records, most recently updated first. An account may have more than one record.</p></div><strong>{rows.length} shown</strong></div>
        {rows.length === 0 ? <p>No test subscriptions recorded yet.</p> : <div className="admin-table-wrap"><table><thead><tr><th>Account</th><th>Plan</th><th>Status</th><th>Period / trial ends</th><th>Updated</th></tr></thead><tbody>{rows.map((row, i) => <tr key={i}><td>{row.account_email ?? "Email unavailable"}</td><td>{plans[row.plan_price_id] ?? "Other plan"}</td><td><span className="admin-status">{row.subscription_status}</span></td><td>{date(row.trial_ends ?? row.period_end)}</td><td>{date(row.last_updated)}</td></tr>)}</tbody></table></div>}</section>}
    </section></main>;
}

