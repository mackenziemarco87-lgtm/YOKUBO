"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type Workspace = { id: string; name: string; role: string; roleLabel: string; access_allowed: boolean };
type Agent = { id: string; name: string; workspace_id: string };
type Metrics = { team: number | null; agents: number | null; conversations: number | null };
type Props = { workspaces: Workspace[]; agents: Agent[]; metrics: Record<string, Metrics>; workspacesUnavailable: boolean; agentsUnavailable: boolean };

export function WorkspaceSearch({ workspaces, agents, metrics, workspacesUnavailable, agentsUnavailable }: Props) {
  const [query, setQuery] = useState("");
  const [searchSlot, setSearchSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSearchSlot(document.getElementById("workspace-search-slot")); }, []);
  const normalized = query.trim().toLocaleLowerCase();
  const matches = (value: string) => value.toLocaleLowerCase().includes(normalized);
  const filteredWorkspaces = normalized ? workspaces.filter(workspace => matches(workspace.name)) : workspaces;
  const filteredAgents = normalized ? agents.filter(agent => matches(agent.name)) : [];
  const workspaceById = new Map(workspaces.map(workspace => [workspace.id, workspace]));
  const search = <div className="hub-search-control"><label className="hub-search-label" htmlFor="workspace-search">Search workspaces and agents</label><span aria-hidden="true" className="hub-search-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg></span><input id="workspace-search" className="hub-search-input" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search workspaces, agents..." autoComplete="off" /></div>;

  return <section className="hub-search-section" aria-label="Workspaces">
    {searchSlot ? createPortal(search, searchSlot) : search}
    {agentsUnavailable && <p className="hub-search-note" role="status">Agent search is unavailable. Try again later.</p>}
    {filteredWorkspaces.length > 0 && <div className="workspace-list">
      {filteredWorkspaces.map(workspace => {
        const metric = metrics[workspace.id];
        const destination = workspace.access_allowed ? `/workspace/${workspace.id}` : workspace.role === "owner" ? "/plans#paid-plans" : "/workspace";
        return <Link className="workspace-card workspace-card-link hub-workspace-card" href={destination} key={workspace.id}>
          <div className="hub-card-identity"><div className="workspace-card-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 21V4h14v17M3 21h18M9 8h1m4 0h1m-6 4h1m4 0h1m-4 9v-5h2v5" /></svg></div>
          <div><span className={workspace.access_allowed ? "hub-card-status" : "hub-card-status paused"}>{workspace.access_allowed ? "Available" : "Access paused"}</span><h2>{workspace.name}</h2><p>Workspace · {workspace.roleLabel}</p></div></div>
          <div className="hub-card-metrics" aria-label="Workspace statistics">
            <div><span className="hub-metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5v1" /></svg></span><strong>{metric?.team ?? "—"}</strong><small>Team members</small></div>
            <div><span className="hub-metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="7" width="16" height="13" rx="3" /><path d="M12 3v4m-4 5h.01M16 12h.01M9 16h6" /></svg></span><strong>{metric?.agents ?? "—"}</strong><small>AI agents</small></div>
            <div><span className="hub-metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20h16M6 17v-5m5 5V7m5 10V4" /></svg></span><strong>{metric?.conversations ?? "—"}</strong><small>Test conversations · 30 days</small></div>
          </div>
          <span className="hub-manage-link">{workspace.access_allowed ? "Manage workspace" : workspace.role === "owner" ? "Choose a plan" : "Access paused"} <span aria-hidden="true">→</span></span>
        </Link>;
      })}
    </div>}
    {!workspacesUnavailable && workspaces.length > 30 && <p className="hub-search-note">Statistics are shown for the first 30 workspaces. A dash means information is unavailable for your role or workspace.</p>}
    {filteredWorkspaces.length > 0 && <p className="hub-search-note">A dash means statistics are unavailable for your role or workspace. Conversation totals cover saved website tests from the last 30 days.</p>}
    {normalized && filteredAgents.length > 0 && <div className="hub-agent-results"><h3>Agents</h3><ul>{filteredAgents.map(agent => {
      const workspace = workspaceById.get(agent.workspace_id);
      return <li key={agent.id}><Link href={`/workspace/${agent.workspace_id}/agents`}><strong>{agent.name}</strong><span>{workspace?.name ?? "Workspace"}</span></Link></li>;
    })}</ul></div>}
    {normalized && filteredWorkspaces.length === 0 && filteredAgents.length === 0 && <p role="status">No matching workspaces or accessible agents.</p>}
    {normalized && agents.length === 500 && <p className="hub-search-note">Agent results include the first 500 accessible agents.</p>}
  </section>;
}
