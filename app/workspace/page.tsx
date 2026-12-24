export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createWorkspace } from "./actions";
import { acceptInvitation } from "./team-actions";
import { teamRoleLabel } from "./team-roles";
import "./workspace-hub.css";

type WorkspacePageProps = {
  searchParams: Promise<{ created?: string; error?: string; setup?: string; invitation?: string }>;
};

export default async function WorkspacePage({ searchParams }: WorkspacePageProps) {
  const supabase = await createClient();
  const [{ data: { user } }, params] = await Promise.all([
    supabase.auth.getUser(),
    searchParams,
  ]);

  if (!user) redirect("/sign-in?next=%2Fworkspace");
  const { data: invitations, error: invitationsError } = await supabase.rpc("list_my_workspace_invitations");

  const { data: workspacesData, error: workspaceReadError } = await supabase.rpc(process.env.VERCEL_ENV === "production" ? "list_my_live_workspaces" : "list_my_sandbox_workspaces");
  const workspaces: Array<{ id: string; name: string; created_at: string; role: string; access_allowed: boolean }> = workspacesData ?? [];

  const databaseSetupNeeded =
    params.setup === "database" ||
    workspaceReadError?.code === "42P01" ||
    workspaceReadError?.code === "PGRST202" ||
    workspaceReadError?.code === "PGRST200" ||
    workspaceReadError?.code === "PGRST205";

  return (
    <main className="workspace-page">
      <header className="workspace-topbar">
        <Link className="yokubo-brand" href="/index.html">
          <span className="yokubo-mark">y</span>
          <span>YOKUBO</span>
        </Link>
        <span className="workspace-account">{user.email}</span>
      </header>

      <section className="workspace-content workspace-hub" aria-labelledby="workspace-title">
        <header className="hub-hero"><div className="hub-hero-copy"><p className="hub-kicker"><span aria-hidden="true">✦</span> YOUR YOKUBO WORKSPACE</p>
          <h1 id="workspace-title">{workspaces.length ? <>Your ideas.<br/><span>Connected.</span></> : <>Create your<br/><span>workspace.</span></>}</h1>
          <p>Bring your business, your team and your AI agents together in one place.</p>
          <div className="hub-hero-actions"><a href="#your-workspaces" className="hub-primary">Explore workspaces <span aria-hidden="true">↗</span></a><a href="#create-title" className="hub-secondary">+ New workspace</a></div>
        </div><div className="hub-orbit" aria-hidden="true"><div className="hub-orbit-ring hub-ring-one"/><div className="hub-orbit-ring hub-ring-two"/><div className="hub-orbit-core">y</div><span className="hub-orbit-node hub-node-one">✦</span><span className="hub-orbit-node hub-node-two">◈</span><span className="hub-orbit-node hub-node-three">⌁</span></div></header>
        <div className="hub-section-heading" id="your-workspaces"><div><p className="hub-kicker">YOUR SPACE</p><h2>Your workspaces</h2><p>Choose a workspace to continue.</p></div><span className="hub-count">{workspaceReadError ? "Unavailable" : `${workspaces.length} ${workspaces.length === 1 ? "workspace" : "workspaces"}`}</span></div>
        {params.invitation === "error" && <p className="workspace-error" role="alert">This invitation could not be accepted. Check you signed in with the invited and verified email.</p>}
        {params.invitation === "limit" && <p className="workspace-error" role="alert">This workspace’s free trial has reached its team limit. Ask its owner for help.</p>}
        {workspaces.some(workspace => !workspace.access_allowed) && <p className="workspace-notice" role="status">A workspace is paused because its owner does not have an active plan. Owners can <Link href="/plans">choose a plan</Link>; team members can ask the owner to restore access.</p>}
        {invitationsError ? <p className="workspace-error">Invitations could not be loaded.</p> : invitations?.length ? <section className="workspace-card" aria-labelledby="invitations-title"><h2 id="invitations-title">Your invitations</h2>{invitations.map((invite: {id:string;workspace_name:string;role:string}) => <div className="hotel-request-item" key={invite.id}><div className="hotel-request-copy"><strong>{invite.workspace_name}</strong><span>{teamRoleLabel(invite.role)}</span></div><form action={acceptInvitation}><input type="hidden" name="invitation_id" value={invite.id} /><button type="submit" className="hotel-request-action">Accept invitation</button></form></div>)}</section> : null}

        {params.created === "1" && (
          <p className="workspace-notice" role="status">
            Your workspace is ready. It is private to you until you invite teammates.
          </p>
        )}
        {params.error === "name" && (
          <p className="workspace-error" role="alert">
            Enter a workspace name between 1 and 120 characters.
          </p>
        )}
        {params.error === "create" && (
          <p className="workspace-error" role="alert">
            We couldn’t create the workspace. Please try again.
          </p>
        )}
        {params.error === "limit" && (
          <p className="workspace-error" role="alert">
            You have reached your plan’s workspace limit. Your existing workspaces are still available.
          </p>
        )}

        {databaseSetupNeeded ? (
          <section className="workspace-setup" aria-labelledby="workspace-setup-title">
            <h2 id="workspace-setup-title">One-time database setup needed</h2>
            <p>
              The secure workspace tables are ready in the preview code, but
              they still need to be added to your Supabase project.
            </p>
            <ol>
              <li>Open your Supabase project and choose SQL Editor.</li>
              <li>Open the migration file linked below and copy its contents.</li>
              <li>Paste the SQL into a new Supabase query and click Run.</li>
            </ol>
            <a
              className="workspace-action"
              href="https://github.com/mackenziemarco87-lgtm/YOKUBO/blob/codex/stage-1-foundation/supabase/migrations/20261123190000_workspace_foundation.sql"
              target="_blank"
              rel="noreferrer"
            >
              Open workspace database setup SQL
            </a>
            <a
              className="workspace-secondary-action"
              href="https://supabase.com/dashboard"
              target="_blank"
              rel="noreferrer"
            >
              Open Supabase Dashboard
            </a>
          </section>
        ) : (
          <>
            {workspaceReadError && (
              <p className="workspace-error" role="alert">
                We couldn’t load your workspaces. Refresh the page or try again later.
              </p>
            )}

            {workspaces.length > 0 && (
              <div className="workspace-list">
                {workspaces.map((workspace) => {
                  const role = workspace.role;

                  return (
                    <Link className="workspace-card workspace-card-link" href={workspace.access_allowed ? `/workspace/${workspace.id}` : role === "owner" ? "/plans#paid-plans" : "/workspace"} key={workspace.id}>
                      <div className="workspace-card-mark" aria-hidden="true">Y</div>
                      <div>
                        <h2>{workspace.name}</h2>
                        <p>Workspace · {teamRoleLabel(role ?? "member")}{!workspace.access_allowed && " · Access paused"}</p>
                      </div>
                    <span className="workspace-card-arrow" aria-hidden="true">→</span>
                    </Link>
                  );
                })}
              </div>
            )}

            <section className="workspace-create-card" aria-labelledby="create-title">
              <h2 id="create-title">
                {workspaces.length ? "Add another workspace" : "Name your workspace"}
              </h2>
              <p>
                You’ll be the owner. You can invite teammates after the workspace is created.
              </p>
              <form action={createWorkspace} className="workspace-create-form">
                <label htmlFor="workspace-name">Business or project name</label>
                <input
                  id="workspace-name"
                  name="name"
                  type="text"
                  autoComplete="organization"
                  maxLength={120}
                  placeholder="For example, Savannah Trails"
                  required
                />
                <button className="workspace-action" type="submit">
                  Create workspace
                </button>
              </form>
            </section>
          </>
        )}

        <Link className="workspace-back" href="/index.html">
          ← Back to the hotel demo
        </Link>
      </section>
    </main>
  );
}

