export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CustomerList } from "./customer-list";
import "../subscriptions/subscriptions.css";

export default async function CustomersPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data, error } = await supabase.rpc("admin_test_customers");
  return <main className="admin-page"><header className="admin-top"><Link href="/admin/subscriptions">← Subscriptions</Link><span>Owner overview</span></header><section className="admin-content"><p className="admin-eyebrow">YOKUBO ADMIN</p><h1>Customers<span>.</span></h1><p className="admin-intro">Find accounts, review their test plan and usage, and keep private support notes.</p><p className="admin-notice">Sandbox data only. Payment alerts reflect recorded subscription status; check Stripe for payment details.</p>{error ? <section className="admin-panel"><h2>Customer tools unavailable</h2><p>The sandbox customer tools may not be installed, or your account may not have administrator access.</p></section> : <CustomerList rows={data ?? []} />}</section></main>;
}
