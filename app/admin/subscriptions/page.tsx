export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "./subscriptions.css";
import { SubscriptionList } from "./subscription-list";

type Subscription = { account_email: string | null; plan_price_id: string; subscription_status: string; period_end: string | null; trial_ends: string | null; last_updated: string };
const plans: Record<string, string> = { sandbox_free_trial: "30-day free trial", price_1UgAJMBuFp984TxnNQJI9Jn7: "Pro", price_1UgAMGBuFp984TxniKRD3wxh: "Premium", price_1UjOQXBuFp984Txnyd7RKGKZ: "Hotel" };
function date(value: string | null) { return value ? new Date(value).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"; }

export default async function AdminSubscriptions() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const production = process.env.VERCEL_ENV === "production";
  if (production) {
    const { data: allowed, error: authorizationError } = await supabase.rpc("is_platform_admin");
    if (authorizationError || allowed !== true) notFound();
  }
  const { data, error } = await supabase.rpc(production ? "admin_live_subscriptions" : "admin_test_subscriptions");
  const livePlans: Record<string, string> = {};
  if (process.env.STRIPE_LIVE_PRICE_PRO) livePlans[process.env.STRIPE_LIVE_PRICE_PRO] = "Pro";
  if (process.env.STRIPE_LIVE_PRICE_PREMIUM) livePlans[process.env.STRIPE_LIVE_PRICE_PREMIUM] = "Premium";
  if (process.env.STRIPE_LIVE_PRICE_HOTEL) livePlans[process.env.STRIPE_LIVE_PRICE_HOTEL] = "Hotel";
  const rows = (data ?? []) as Subscription[];
  return <main className="admin-page"><header className="admin-top"><Link href="/workspace">← YOKUBO workspace</Link><span>Owner overview</span></header>
    <section className="admin-content"><p className="admin-eyebrow">YOKUBO ADMIN</p><h1>Subscriptions<span>.</span></h1>
      <p className="admin-intro">See the plans recorded for your customers in one place.</p>
      {!production && <p><Link href="/admin/customers" className="admin-customer-link">Customers, usage and support notes →</Link></p>}
      <p><Link href="/admin/requests" className="admin-customer-link">Support and feedback inbox →</Link></p>
      <p className="admin-notice">{production ? "Live subscription records · Stripe remains the source of truth for billing and payment details." : "Test data only · These are sandbox subscriptions, not live payments. Stripe remains the source of truth."}</p>
      {error ? <section className="admin-panel"><h2>Overview unavailable</h2><p>Access is restricted to approved platform administrators. If you are the owner, check the database setup and try again.</p></section> : <SubscriptionList rows={rows.map(row => ({ ...row, plan: (production ? livePlans : plans)[row.plan_price_id] ?? "Other plan", ends: date(row.trial_ends ?? row.period_end), updated: date(row.last_updated) }))} />}
    </section></main>;
}


