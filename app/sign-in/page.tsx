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
        <span className="preview-label">CREATOR PLATFORM · PREVIEW</span>
      </header>
      <section className="signin-layout" aria-labelledby="signin-title">
        <div className="signin-intro">
          <p className="eyebrow">✦ YOUR IDEAS, POWERED BY AI</p>
          <h1 id="signin-title">Build what’s <span>next.</span></h1>
          <p className="signin-subtitle">
            Create AI assistants, bring your team together and build a smarter workspace for your business.
          </p>
          <div className="signin-brand-panel"><div className="signin-future-art" aria-hidden="true"><div className="signin-future-ring ring-outer"/><div className="signin-future-ring ring-inner"/><div className="signin-future-core">y</div><span className="signin-future-node node-one">✦</span><span className="signin-future-node node-two">◈</span><span className="signin-future-node node-three">⌁</span></div><div className="signin-brand-copy"><div><strong>YOKUBO</strong><span>YOUR WORKSPACE</span></div><p>One place for your business, your people and your AI assistants.</p></div></div>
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
          <p className="signin-footnote">Your workspace, your ideas, your next step.</p>
        </div>
      </section>
      <footer className="signin-footer">YOKUBO · A space to build what’s next.</footer>
    </main>
  );
}
