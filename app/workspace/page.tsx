export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createWorkspace } from "./actions";
import { acceptInvitation } from "./team-actions";
import { teamRoleLabel } from "./team-roles";
import { WorkspaceSearch } from "./workspace-search";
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

  // Only include agents from workspaces this user can open and whose role can view agents.
  const agentWorkspaceIds = workspaces
    .filter(workspace => workspace.access_allowed && workspace.role !== "maintenance")
    .map(workspace => workspace.id);
  const { data: visibleAgents, error: agentsError } = agentWorkspaceIds.length
    ? await supabase.from("hotel_agents").select("id,name,workspace_id").in("workspace_id", agentWorkspaceIds).order("name").limit(500)
    : { data: [], error: null };

  // Read dashboard totals only for workspace managers. A missing or restricted
  // result is shown as unavailable, rather than represented as zero.
  const metricPairs = await Promise.all(workspaces.slice(0, 30).map(async workspace => {
    if (!workspace.access_allowed || !["owner", "admin"].includes(workspace.role)) {
      return [workspace.id, { team: null, agents: null, conversations: null }] as const;
    }
    const [team, agents, performance] = await Promise.all([
      supabase.from("workspace_members").select("user_id", { count: "exact", head: true }).eq("workspace_id", workspace.id),
      supabase.from("hotel_agents").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id),
      process.env.VERCEL_ENV === "production" ? Promise.resolve({ data: [], error: new Error("Performance unavailable") }) : supabase.rpc("sandbox_workspace_performance", { target_workspace: workspace.id }),
    ]);
    const conversations = performance.error ? null : (performance.data ?? []).reduce((total: number, row: { conversations: number | string }) => total + Number(row.conversations || 0), 0);
    return [workspace.id, { team: team.error ? null : team.count, agents: agents.error ? null : agents.count, conversations }] as const;
  }));
  const workspaceMetrics = Object.fromEntries(metricPairs);

  const databaseSetupNeeded =
    params.setup === "database" ||
    workspaceReadError?.code === "42P01" ||
    workspaceReadError?.code === "PGRST200" ||
    workspaceReadError?.code === "PGRST205";

  return (
    <main className="workspace-page">
      <header className="workspace-topbar">
        <Link className="yokubo-brand" href="/index.html">
          <span className="yokubo-mark">y</span>
          <span>YOKUBO</span>
        </Link>
        <div id="workspace-search-slot" className="workspace-search-slot" />
        <span className="workspace-account">{user.email}</span>
      </header>

      <section className="workspace-content workspace-hub" aria-labelledby="workspace-title">
        <header className="hub-hero"><div className="hub-hero-copy">
          <p className="hub-kicker">YOKUBO</p>
          <h1 id="workspace-title">{workspaces.length ? "Your workspaces" : "Set up your workspace"}</h1>
          <p>Manage your business, team and assistants in one place.</p>
          <div className="hub-hero-actions"><a href="#your-workspaces" className="hub-primary">View workspaces</a><a href="#create-title" className="hub-secondary">Create workspace</a></div>
        </div><div className="hub-illustration" aria-hidden="true"><div className="hub-illustration-sheet"><i /><i /><i /><i /></div></div></header>
        <div className="hub-section-heading" id="your-workspaces"><div><p className="hub-kicker">WORKSPACES</p><h2>Your workspaces</h2><p>Choose a workspace to continue.</p></div><span className="hub-count">{workspaceReadError ? "Unavailable" : `${workspaces.length} ${workspaces.length === 1 ? "workspace" : "workspaces"}`}</span></div>
        {params.invitation === "error" && <p className="workspace-error" role="alert">This invitation could not be accepted. Check you signed in with the invited and verified email.</p>}
        {params.invitation === "limit" && <p className="workspace-error" role="alert">This workspace’s free trial has reached its team limit. Ask its owner for help.</p>}
        {workspaces.some(workspace => !workspace.access_allowed) && <p className="workspace-notice" role="status">A workspace is paused because its owner does not have an active plan or trial. Its information is safely stored. Owners can <Link href="/plans#paid-plans">choose a plan</Link>; team members can ask the owner to restore access.</p>}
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

            <WorkspaceSearch
              workspaces={workspaces.map(workspace => ({ ...workspace, roleLabel: teamRoleLabel(workspace.role ?? "member") }))}
              agents={visibleAgents ?? []}
              metrics={workspaceMetrics}
              workspacesUnavailable={Boolean(workspaceReadError)}
              agentsUnavailable={Boolean(agentsError || workspaceReadError)}
            />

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
