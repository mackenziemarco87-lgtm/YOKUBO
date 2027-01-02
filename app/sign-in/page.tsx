import Link from "next/link";
import SignInForm from "./sign-in-form";
import "./signin-future.css";

type SignInPageProps = {
  searchParams: Promise<{ auth?: string }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const [{ auth }, configured] = await Promise.all([
    searchParams,
    Promise.resolve(Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )),
  ]);

  return (
    <main className="signin-page">
      <header className="signin-header">
        <Link className="yokubo-brand" href="/index.html" aria-label="Return to the hotel demo">
          <span className="yokubo-mark">y</span>
          <span>YOKUBO</span>
        </Link>
        <span className="preview-label">BUSINESS WORKSPACE</span>
      </header>
      <section className="signin-layout" aria-labelledby="signin-title">
        <div className="signin-intro">
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1 id="signin-title">Manage your business in one place.</h1>
          <p className="signin-subtitle">
            Manage your team, assistants and customer conversations from one workspace.
          </p>
          <div className="signin-brand-panel"><div className="signin-brand-copy"><div><strong>YOKUBO</strong><span>YOUR WORKSPACE</span></div><p>One place for your business, team and assistants.</p></div></div>
          <Link className="demo-link" href="/index.html">
            Explore the hotel demo <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="signin-card">
          <div className="signin-card-heading">
            <h2>Welcome to YOKUBO</h2>
            <p>Sign in or create your workspace account.</p>
          </div>
          {auth === "confirmation" && (
            <p className="signin-message" role="alert">
              We couldn’t verify that email link. It may have expired. Request a fresh confirmation email and try again.
            </p>
          )}
          {auth === "setup" && (
            <p className="setup-note" role="alert">
              Supabase sign-in is not configured for this preview.
            </p>
          )}
          <SignInForm configured={configured} />
          {!configured && (
            <p className="setup-note" role="status">
              Sign-in isn’t connected on this preview yet. The Supabase project
              configuration is still needed.
            </p>
          )}
          <p className="signin-footnote">Access your workspace securely.</p>
        </div>
      </section>
      <footer className="signin-footer">YOKUBO · Business workspace</footer>
    </main>
  );
}
