"use client";

import { useState } from "react";

type Row = { account_email: string | null; subscription_status: string; plan: string; ends: string; updated: string };

export function SubscriptionList({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const statuses = Array.from(new Set(rows.map(row => row.subscription_status))).sort();
  const filtered = rows.filter(row => (status === "all" || row.subscription_status === status) && `${row.account_email ?? ""} ${row.plan}`.toLowerCase().includes(query.trim().toLowerCase()));
  const count = (value: string) => rows.filter(row => row.subscription_status === value).length;
  return <>
    <div className="admin-stats" aria-label="Subscription record summary">
      <div><strong>{rows.length}</strong><span>Records shown</span></div>
      <div><strong>{count("active")}</strong><span>Active</span></div>
      <div><strong>{count("trialing")}</strong><span>In trial</span></div>
      <div><strong>{count("past_due")}</strong><span>Past due</span></div>
    </div>
    <section className="admin-panel"><div className="admin-panel-heading"><div><h2>Recorded subscriptions</h2><p>Up to 200 records, most recently updated first. Counts are records, and an account may have more than one.</p></div><strong>{filtered.length} shown</strong></div>
      <div className="admin-filters"><label>Search by email or plan<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search subscriptions" /></label><label>Status<select value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option>{statuses.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label></div>
      {rows.length === 0 ? <p>No test subscriptions recorded yet.</p> : filtered.length === 0 ? <p>No subscriptions match your filters.</p> : <div className="admin-table-wrap"><table><thead><tr><th>Account</th><th>Plan</th><th>Status</th><th>Period / trial ends</th><th>Updated</th></tr></thead><tbody>{filtered.map((row, i) => <tr key={i}><td>{row.account_email ?? "Email unavailable"}</td><td>{row.plan}</td><td><span className="admin-status">{row.subscription_status}</span></td><td>{row.ends}</td><td>{row.updated}</td></tr>)}</tbody></table></div>}
    </section>
  </>;
}
