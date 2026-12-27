export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requestAccountDeletion, signOut, updateDisplayName } from "./actions";
import { PasswordReset } from "./password-reset";
import { AppearanceSettings } from "./appearance";
import "./settings.css";

export default async function AccountSettings({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const supabase = await createClient();
  const [{ data: { user } }, params] = await Promise.all([supabase.auth.getUser(), searchParams]);
  if (!user) redirect("/sign-in");
  const displayName = typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name : "";
  return <main className="workspace-page"><header className="workspace-topbar"><Link href="/workspace" className="yokubo-brand"><span className="yokubo-mark">y</span> YOKUBO</Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content settings-page"><p className="settings-kicker">YOUR ACCOUNT</p><h1>Make it yours<span>.</span></h1><p className="settings-intro">Manage how you appear in YOKUBO.</p>
      <section className="settings-card"><div className="settings-card-heading"><span className="settings-avatar" aria-hidden="true">{(displayName || user.email || "Y").slice(0, 1).toUpperCase()}</span><div><h2>Profile</h2><p>Your account details</p></div></div>
        {params.result === "saved" && <p className="settings-message" role="status">Your display name has been saved.</p>}
        {params.result === "invalid" && <p className="settings-message settings-error" role="alert">Enter a name between 1 and 80 characters.</p>}
        {params.result === "error" && <p className="settings-message settings-error" role="alert">We couldn’t save your name. Please try again.</p>}
        {params.result === "signout_error" && <p className="settings-message settings-error" role="alert">We couldn’t sign you out. Please try again.</p>}
        <form action={updateDisplayName}><label htmlFor="displayName">Display name</label><p className="settings-help">The name saved on your YOKUBO account.</p><input id="displayName" name="displayName" defaultValue={displayName} required maxLength={80} autoComplete="name" placeholder="Your name"/><button type="submit">Save changes</button></form>
        <div className="settings-email"><strong>Sign-in email</strong><p>{user.email ?? "Not available"}</p></div>
      </section>
      <section className="settings-card"><div className="settings-section-label">APPEARANCE</div><h2>Choose your look</h2><p>Choose light, dark, or follow your device’s setting.</p><AppearanceSettings /></section>
      <section className="settings-card"><div className="settings-section-label">LANGUAGE</div><h2>Language</h2><p>English is currently available. More languages will be added when their translations are ready.</p></section>
      <section className="settings-card"><div className="settings-section-label">SECURITY</div><h2>Password & sign-in</h2><p>Send a password reset link to your sign-in email, or sign out of this browser.</p><div className="settings-actions"><PasswordReset email={user.email ?? ""}/><form action={signOut}><button className="settings-secondary" type="submit">Sign out of this browser</button></form></div></section>
      <section className="settings-card"><div className="settings-section-label">YOUR SUBSCRIPTION</div><h2>Plan & usage</h2><p>Review your test plan and see your AI credit allowance.</p><div className="settings-links"><Link href="/plans">Plans and billing <span>↗</span></Link><Link href="/plans#ai-credits">AI credit usage <span>↗</span></Link></div></section>
      <section className="settings-card"><div className="settings-section-label">YOUR WORK</div><h2>Workspaces & team</h2><p>Open your workspaces to manage your business and teammates.</p><div className="settings-links"><Link href="/workspace">Your workspaces <span>↗</span></Link></div></section>
      {process.env.VERCEL_ENV === "production" ? <section className="settings-card"><div className="settings-section-label">PRIVACY</div><h2>Request account deletion</h2><p>Review how to submit a request to the YOKUBO team.</p><div className="settings-links"><Link href="/account/deletion">Request account deletion →</Link></div></section> : <section className="settings-card"><div className="settings-section-label">PRIVACY</div><h2>Request account deletion</h2><p>Save a request in the test deletion inbox. This sandbox feature does not guarantee a response. An administrator email may be sent when test notifications are configured; delivery is not guaranteed.</p><p>Submitting a request does not immediately delete your account. Subscription cancellation and deletion of data held by other providers may require separate steps. We may need to verify your identity and clarify which information is covered.</p>{params.result === "deletion_requested" && <p className="settings-message" role="status">Your request was recorded in the test deletion inbox. It has not been processed yet.</p>}{params.result === "deletion_request_error" && <p className="settings-message settings-error" role="alert">We couldn’t record your request. Please try again or email us.</p>}<form action={requestAccountDeletion}><button type="submit">Save test deletion request</button></form><div className="settings-links"><a href="mailto:digitalsolutions.ai01@gmail.com?subject=YOKUBO%20account%20deletion%20request">Email us instead <span>↗</span></a><Link href="/data-deletion">Read the draft deletion instructions <span>↗</span></Link></div></section>}
    </section></main>;
}
