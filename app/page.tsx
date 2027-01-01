import Link from "next/link";
import SignInForm from "./sign-in/sign-in-form";
import "./sign-in/signin-future.css";

export default function Home() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  return (
    <main className="signin-page">
      <header className="signin-header">
        <Link className="yokubo-brand" href="/" aria-label="YOKUBO home">
          <span className="yokubo-mark">y</span>
          <span>YOKUBO</span>
        </Link>
        <span className="preview-label">WORKSPACE PREVIEW</span>
      </header>

      <section className="signin-layout" aria-labelledby="signin-title">
        <div className="signin-intro">
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1 id="signin-title">Manage your business in one place.</h1>
          <p className="signin-subtitle">
            Sign in to manage your workspace, team and assistants. You can also explore the hotel demo.
          </p>
          <Link className="demo-link" href="/index.html">
            Explore the hotel dashboard demo <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="signin-card">
          <div className="signin-card-heading">
            <h2>Welcome to YOKUBO</h2>
            <p>Sign in or create your workspace account.</p>
          </div>
          <SignInForm configured={supabaseConfigured} />
          {!supabaseConfigured && (
            <p className="setup-note" role="status">
              Sign-in is not connected yet. This preview shows the screen; the
              Supabase project still needs to be configured.
            </p>
          )}
          <p className="signin-footnote">
            Use your YOKUBO account to sign in.
          </p>
        </div>
      </section>
      <footer className="signin-footer">YOKUBO · Business workspace</footer>
    </main>
  );
}
