export const dynamic = "force-dynamic";

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { productionDeletionEnabled } from "@/lib/deletion-production-server";
import { submitDeletionRequest } from "./actions";
import "./deletion.css";

export default async function AccountDeletion({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { result } = await searchParams;
  const enabled = productionDeletionEnabled();
  let signedIn = false;
  if (enabled) {
    try { const db = await createClient(); const { data, error } = await db.auth.getUser(); signedIn = !error && Boolean(data.user); }
    catch { signedIn = false; }
  }
  return <main className="deletion-page"><section className="deletion-card">
    <Link href="/" className="deletion-brand">YOKUBO</Link>
    <p className="deletion-eyebrow">YOUR ACCOUNT</p>
    <h1>Request account deletion</h1>
    <p>Send a request to the YOKUBO team. We may need to verify your identity and review your account, shared workspaces and billing before processing it.</p>
    <p>Submitting this request does not immediately delete your account or cancel a subscription. We’ll review the request and explain any separate steps.</p>
    {result === "submitted" && <p className="deletion-message" role="status">Your request was recorded. It has not been processed yet.</p>}
    {result === "error" && <p className="deletion-message deletion-error" role="alert">We couldn’t record your request. You may already have an open request. Please contact us if you need help.</p>}
    {result === "unavailable" && <p className="deletion-message deletion-error" role="alert">Online requests are unavailable. Please contact us by email.</p>}
    {result === "sign_in" && <p className="deletion-message deletion-error" role="alert">Please sign in, then return to this page.</p>}
    {enabled && signedIn && result !== "submitted" && <form action={submitDeletionRequest}><button className="deletion-button" type="submit">Submit deletion request</button></form>}
    {enabled && !signedIn && <p><Link className="deletion-button" href="/sign-in">Sign in to request deletion</Link></p>}
    {!enabled && <p>Online requests are not available here yet.</p>}
    <p>Need help or can’t sign in? <a href="mailto:digitalsolutions.ai01@gmail.com?subject=YOKUBO%20account%20deletion%20request">Email the YOKUBO team</a>.</p>
  </section></main>;
}
