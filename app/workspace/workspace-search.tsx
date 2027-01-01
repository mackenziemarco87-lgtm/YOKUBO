"use client";

import Link from "next/link";
import { useState } from "react";

type Workspace = { id: string; name: string; role: string; roleLabel: string; access_allowed: boolean };
type Agent = { id: string; name: string; workspace_id: string };
type Props = { workspaces: Workspace[]; agents: Agent[]; workspacesUnavailable: boolean; agentsUnavailable: boolean };

export function WorkspaceSearch({ workspaces, agents, workspacesUnavailable, agentsUnavailable }: Props) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const matches = (value: string) => value.toLocaleLowerCase().includes(normalized);
  const filteredWorkspaces = normalized ? workspaces.filter(workspace => matches(workspace.name)) : workspaces;
  const filteredAgents = normalized ? agents.filter(agent => matches(agent.name)) : [];
  const paused = workspaces.filter(workspace => !workspace.access_allowed).length;
  const workspaceById = new Map(workspaces.map(workspace => [workspace.id, workspace]));

  return <section className="hub-search-section" aria-label="Workspace search and statistics">
    <div className="hub-search-stats">
      <div><strong>{workspacesUnavailable ? "—" : workspaces.length}</strong><span>Workspaces</span></div>
      <div><strong>{workspacesUnavailable ? "—" : paused}</strong><span>Paused workspaces</span></div>
      <div><strong>{agentsUnavailable ? "—" : agents.length === 500 ? "500+" : agents.length}</strong><span>Accessible agents{agents.length === 500 ? " (first 500)" : ""}</span></div>
    </div>
    <label className="hub-search-label" htmlFor="workspace-search">Search workspaces and agents</label>
    <input id="workspace-search" className="hub-search-input" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name" autoComplete="off" />
    {agentsUnavailable && <p className="hub-search-note" role="status">Agent search is unavailable. Try again later.</p>}
    {filteredWorkspaces.length > 0 && <div className="workspace-list">
      {filteredWorkspaces.map(workspace => <Link className="workspace-card workspace-card-link" href={workspace.access_allowed ? `/workspace/${workspace.id}` : workspace.role === "owner" ? "/plans#paid-plans" : "/workspace"} key={workspace.id}>
        <div className="workspace-card-mark" aria-hidden="true">Y</div>
        <div><h2>{workspace.name}</h2><p>Workspace · {workspace.roleLabel}{!workspace.access_allowed && " · Access paused"}</p></div>
        <span className="workspace-card-arrow" aria-hidden="true">→</span>
      </Link>)}
    </div>}
    {normalized && filteredAgents.length > 0 && <div className="hub-agent-results"><h3>Agents</h3><ul>{filteredAgents.map(agent => {
      const workspace = workspaceById.get(agent.workspace_id);
      return <li key={agent.id}><Link href={`/workspace/${agent.workspace_id}/agents`}><strong>{agent.name}</strong><span>{workspace?.name ?? "Workspace"}</span></Link></li>;
    })}</ul></div>}
    {normalized && filteredWorkspaces.length === 0 && filteredAgents.length === 0 && <p role="status">No matching workspaces or accessible agents.</p>}
    {normalized && agents.length === 500 && <p className="hub-search-note">Agent results include the first 500 accessible agents.</p>}
  </section>;
}
