import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { inviteTeammate, revokeInvitation, removeTeammate } from "../team-actions";
import { teamRoleLabel } from "../team-roles";
import "./business-workspace.css";

type Member = { user_id: string; email: string | null; role: string; display_name: string | null };
type Invitation = { id: string; email: string; role: string };
type Props = { workspaceId: string; workspaceName: string; role: string; userId: string; email: string; teamStatus?: string };

const teamMessages: Record<string, string> = {
  joined: "You joined this workspace.",
  invited: "Invitation created. Your teammate can accept it after signing in with the invited email.",
  revoked: "Invitation cancelled.",
  removed: "Team member removed.",
  duplicate: "This person is already a member or has a pending invitation.",
  limit: "The team limit for this plan has been reached.",
  invalid: "Check the email and role, then try again.",
  error: "The team change could not be saved. Please try again.",
};

export async function BusinessWorkspace({ workspaceId, workspaceName, role, userId, email, teamStatus }: Props) {
  const db = await createClient();
  const canManageTeam = ["owner", "admin", "executive_housekeeper", "reception"].includes(role);
  const canViewAgents = role !== "maintenance";
  const canEditAgents = ["owner", "admin"].includes(role);
  const [agentsResult, teamResult, invitationsResult] = await Promise.all([
    canViewAgents ? db.from("hotel_agents").select("id,name,job").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
    canManageTeam ? db.rpc("list_workspace_team_details", { target_workspace: workspaceId }) : Promise.resolve({ data: [], error: null }),
    canManageTeam ? db.rpc("list_workspace_invitations", { target_workspace: workspaceId }) : Promise.resolve({ data: [], error: null }),
  ]);
  const agents: Array<{id:string;name:string;job:string}> = agentsResult.data ?? [];
  const team: Member[] = teamResult.data ?? [];
  const invitations: Invitation[] = invitationsResult.data ?? [];

  return <main className="workspace-page business-page">
    <header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{email}</span></header>
    <section className="workspace-content business-workspace">
      <Link className="business-back" href="/workspace">← All workspaces</Link>
      <header className="business-heading"><p>BUSINESS WORKSPACE</p><h1>{workspaceName}</h1><p>Manage your assistants and team in one place.</p></header>
      {canViewAgents ? <section className="business-card" aria-labelledby="business-agents-title">
        <div className="business-card-heading"><div><h2 id="business-agents-title">Your agents</h2><p>Create and manage assistants for your business.</p></div><Link className="workspace-action" href={`/workspace/${workspaceId}/agents`}>{canEditAgents ? (agents.length ? "Manage agents" : "Create an agent") : "View agents"}</Link></div>
        {agentsResult.error ? <p role="status">Agents are unavailable. Please try again later.</p> : agents.length ? <ul className="business-list">{agents.map(agent => <li key={agent.id}><div><strong>{agent.name}</strong><span>{agent.job}</span></div><Link href={`/workspace/${workspaceId}/agents`}>Open agents →</Link></li>)}</ul> : <p>{canEditAgents ? "No agents yet. Create one to get started." : "No agents yet. Ask a workspace owner or manager to create one."}</p>}
        {agents.length === 50 && <p>Showing up to 50 agents.</p>}
      </section> : <section className="business-card"><h2>Workspace access</h2><p>Your role does not include access to agents. Contact your workspace owner for help.</p></section>}
      <section id="team" className="business-card" aria-labelledby="business-team-title">
        <h2 id="business-team-title">Team</h2>
        <p>Manage the people who can access this workspace.</p>
        {teamStatus && teamMessages[teamStatus] && <p className={["duplicate","limit","invalid","error"].includes(teamStatus) ? "workspace-error" : "workspace-notice"} role={["duplicate","limit","invalid","error"].includes(teamStatus) ? "alert" : "status"}>{teamMessages[teamStatus]}</p>}
        {canManageTeam ? teamResult.error || invitationsResult.error ? <p role="status">Team information is unavailable. Please try again later.</p> : <>
          <form action={inviteTeammate} className="business-invite"><input type="hidden" name="workspace_id" value={workspaceId} /><label>Teammate’s email<input name="email" type="email" maxLength={254} required placeholder="name@example.com" /></label><label>Role<select name="role" defaultValue="member"><option value="member">Member</option><option value="admin">Manager</option></select></label><button className="workspace-action" type="submit">Create invitation</button></form>
          <p>Invitations appear after the teammate signs in with the invited, verified email. An invitation email is not sent.</p>
          <h3>Team members</h3><ul className="business-list">{team.map(member => <li key={member.user_id}><div><strong>{member.display_name || member.email || "Email unavailable"}</strong><span>{teamRoleLabel(member.role)}</span></div>{member.user_id !== userId && member.role !== "owner" && (role === "owner" || ["member","maintenance"].includes(member.role)) && <form action={removeTeammate}><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="user_id" value={member.user_id} /><button className="business-secondary" type="submit">Remove access</button></form>}</li>)}</ul>
          <h3>Pending invitations</h3>{invitations.length ? <ul className="business-list">{invitations.map(invite => <li key={invite.id}><div><strong>{invite.email}</strong><span>{teamRoleLabel(invite.role)}</span></div><form action={revokeInvitation}><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="invitation_id" value={invite.id} /><button className="business-secondary" type="submit">Cancel invitation</button></form></li>)}</ul> : <p>No pending invitations.</p>}
        </> : <p>Your workspace owner or manager can manage invitations.</p>}
      </section>
    </section>
  </main>;
}


