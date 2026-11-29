export const dynamic = "force-dynamic";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { saveHotelProfile } from "./actions";
import { addRequest, updateRequestStatus } from "./request-actions";

export default async function HotelWorkspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ profile?: string; request?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError) throw new Error("Unable to load workspace membership");
  if (!membership) notFound();

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("name")
    .eq("id", id)
    .maybeSingle();

  if (workspaceError) throw new Error("Unable to load workspace");
  if (!workspace) notFound();

  const [status, profileResult, requestsResult, agentsResult] = await Promise.all([
    searchParams,
    supabase.from("hotel_profiles").select("city, room_count").eq("workspace_id", id).maybeSingle(),
    supabase.from("hotel_requests").select("id, title, status, created_at").eq("workspace_id", id).order("created_at", { ascending: false }),
    supabase.from("hotel_agents").select("id, name, job").eq("workspace_id", id).order("created_at", { ascending: false }),
  ]);
  const { data: profile, error: profileError } = profileResult;
  const { data: requests, error: requestsError } = requestsResult;
  const { data: agents, error: agentsError } = agentsResult;
  const canEdit = ["owner", "admin"].includes(membership.role);
  const openRequests = requests?.filter((item) => item.status === "open") ?? [];
  const completedRequests = requests?.filter((item) => item.status === "completed") ?? [];

  return (
    <main className="workspace-page">
      <header className="workspace-topbar">
        <Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link>
        <span className="workspace-account">{user.email}</span>
      </header>
      <section className="workspace-content hotel-dashboard">
        <Link className="hotel-dashboard-back" href="/workspace">← All workspaces</Link>
        <div className="hotel-dashboard-heading"><div>
          <p className="hotel-dashboard-overline"><span aria-hidden="true">●</span> YOUR HOTEL WORKSPACE</p>
          <h1>{workspace.name}<span className="hotel-dashboard-dot">.</span></h1>
          <p>Your hotel, at a glance. {profileError ? "Location unavailable." : profile?.city ? `Based in ${profile.city}.` : "Add a location to complete your hotel details."}</p>
        </div><a className="hotel-dashboard-primary" href="#hotel-requests"><span aria-hidden="true">＋</span> Add request</a></div>
        <nav className="hotel-dashboard-nav" aria-label="Workspace tools">
          <a href="#hotel-overview">Overview</a><a href="#hotel-requests">Requests</a><a href="#hotel-details">Hotel details</a><Link href={`/workspace/${id}/agents`}>AI agents</Link><Link href="/index.html">View demo</Link>
        </nav>
        <section id="hotel-overview" aria-labelledby="hotel-overview-title">
          <div className="hotel-dashboard-section-heading"><div><p className="hotel-dashboard-overline">OVERVIEW</p><h2 id="hotel-overview-title">Your hotel today</h2></div><span className="hotel-data-badge">YOUR WORKSPACE</span></div>
          <div className="hotel-metrics">
            <article className="hotel-metric"><div className="hotel-metric-top"><span>ROOMS</span><span className="hotel-metric-icon" aria-hidden="true">⌂</span></div><strong>{profileError ? "Unavailable" : profile?.room_count ?? "Not added"}</strong><p>{profileError ? "Couldn’t load hotel details" : profile?.room_count == null ? "Add your room count below" : "Rooms in your hotel"}</p></article>
            <article className="hotel-metric"><div className="hotel-metric-top"><span>OPEN REQUESTS</span><span className="hotel-metric-icon is-amber" aria-hidden="true">≡</span></div><strong>{requestsError ? "Unavailable" : openRequests.length}</strong><p>{requestsError ? "Couldn’t load requests" : `${completedRequests.length} completed`}</p></article>
            <article className="hotel-metric"><div className="hotel-metric-top"><span>OCCUPANCY</span><span className="hotel-metric-icon is-violet" aria-hidden="true">◔</span></div><strong className="hotel-metric-unavailable">Not connected</strong><p>Connect hotel data in a future update</p></article>
            <article className="hotel-metric"><div className="hotel-metric-top"><span>ARRIVALS</span><span className="hotel-metric-icon is-blue" aria-hidden="true">↘</span></div><strong className="hotel-metric-unavailable">Not connected</strong><p>Connect hotel data in a future update</p></article>
          </div>
        </section>
        <div className="hotel-dashboard-panels">
          <section className="hotel-dashboard-panel" aria-labelledby="hotel-agents-title"><div className="hotel-panel-heading"><span className="hotel-panel-icon" aria-hidden="true">✦</span><div><h2 id="hotel-agents-title">Your AI agents</h2><p>Assistants for this hotel</p></div><span className="hotel-panel-tag">DEMO CHAT</span></div>
            {agentsError ? <p className="hotel-panel-message">Agents couldn’t be loaded right now.</p> : agents?.length ? <div className="hotel-agent-summary"><span className="hotel-agent-avatar" aria-hidden="true">{agents[0].name.trim().charAt(0).toUpperCase() || "✦"}</span><div><strong>{agents[0].name}</strong><p>{agents[0].job}</p></div></div> : <p className="hotel-panel-message">You haven’t created an agent for this hotel yet.</p>}
            <p className="hotel-panel-caption">Agent configurations are saved here. The free chat uses sample replies.</p><Link className="hotel-panel-link" href={`/workspace/${id}/agents`}>{agents?.length ? "View your agents" : "Create an agent"} <span aria-hidden="true">→</span></Link>
          </section>
          <section className="hotel-dashboard-panel" aria-labelledby="hotel-attention-title"><div className="hotel-panel-heading"><span className="hotel-panel-icon is-amber" aria-hidden="true">!</span><div><h2 id="hotel-attention-title">Needs your attention</h2><p>Open requests for this hotel</p></div></div>
            {requestsError ? <p className="hotel-panel-message">Requests couldn’t be loaded right now.</p> : openRequests.length ? <ul className="hotel-attention-list">{openRequests.slice(0, 3).map(item => <li key={item.id}><span aria-hidden="true">◉</span><strong>{item.title}</strong><span>Open</span></li>)}</ul> : <p className="hotel-panel-message">No open requests. You’re all caught up.</p>}
            <a className="hotel-panel-link" href="#hotel-requests">Manage requests <span aria-hidden="true">→</span></a>
          </section>
        </div>
        <section id="hotel-details" className="hotel-detail-section" aria-labelledby="hotel-details-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true">⌂</span><div><p className="hotel-section-overline">YOUR PROPERTY</p><h2 id="hotel-details-title">Hotel details</h2><p>Keep the essentials for {workspace.name} up to date.</p></div><span className="hotel-section-badge">YOUR WORKSPACE</span></div>
          {profileError ? (
            <p className="hotel-section-message">Hotel details could not be loaded. Please try again later.</p>
          ) : (
            <>
              <div className="hotel-detail-summary"><div><span>LOCATION</span><strong>{profile?.city || "Not added yet"}</strong></div><div><span>NUMBER OF ROOMS</span><strong>{profile?.room_count ?? "Not added yet"}</strong></div></div>
              {status.profile === "saved" && <p className="workspace-notice" role="status">Hotel details saved.</p>}
              {status.profile === "invalid" && <p className="workspace-error" role="alert">Check the location and room count, then try again.</p>}
              {status.profile === "error" && <p className="workspace-error" role="alert">Couldn’t save hotel details. Please try again.</p>}
              {canEdit && <form action={saveHotelProfile} className="hotel-detail-form">
                <input type="hidden" name="workspace_id" value={id} />
                <div className="hotel-detail-fields"><div><label htmlFor="city">City or location</label><input id="city" name="city" maxLength={120} defaultValue={profile?.city ?? ""} placeholder="e.g. Barcelona" /></div><div><label htmlFor="room_count">Number of rooms</label><input id="room_count" name="room_count" type="number" min="0" max="100000" defaultValue={profile?.room_count ?? ""} placeholder="e.g. 40" /></div></div>
                <div className="hotel-form-footer"><p>These details are saved to this hotel workspace.</p><button className="hotel-form-save" type="submit">Save hotel details <span aria-hidden="true">→</span></button></div>
              </form>}
            </>
          )}
        </section>
        <section id="hotel-requests" className="hotel-detail-section hotel-requests-section" aria-labelledby="hotel-requests-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem is-amber" aria-hidden="true">≡</span><div><p className="hotel-section-overline">YOUR TEAM’S WORK</p><h2 id="hotel-requests-title">Hotel requests</h2><p>Track what needs attention at your hotel.</p></div>{!requestsError && <span className="hotel-section-badge">{openRequests.length} OPEN</span>}</div>
          {requestsError ? <p className="hotel-section-message">Requests could not be loaded. Please try again later.</p> : <>
            {(status.request === "error" || status.request === "invalid") && <p className="workspace-error" role="alert">Couldn’t save the request. Check your entry and try again.</p>}
            {status.request === "added" && <p className="workspace-notice" role="status">Request added.</p>}
            {status.request === "updated" && <p className="workspace-notice" role="status">Request updated.</p>}
            <form action={addRequest} className="hotel-request-add">
              <input type="hidden" name="workspace_id" value={id} />
              <label htmlFor="request-title">Add a request</label>
              <div><input id="request-title" name="title" maxLength={200} required placeholder="e.g. Extra towels for room 215" /><button type="submit"><span aria-hidden="true">＋</span> Add request</button></div>
            </form>
            <div className="hotel-request-list-heading"><h3>All requests</h3><span>{requests?.length ?? 0} total</span></div>
            <div className="hotel-request-list">
              {requests?.length ? requests.map((item) => <div className="hotel-request-item" key={item.id}>
                <span className={`hotel-request-icon${item.status === "completed" ? " is-done" : ""}`} aria-hidden="true">{item.status === "completed" ? "✓" : "!"}</span>
                <div className="hotel-request-copy"><strong>{item.title}</strong><span className={item.status === "completed" ? "is-done" : ""}>{item.status === "completed" ? "Completed" : "Open"}</span></div>
                <form action={updateRequestStatus}>
                  <input type="hidden" name="workspace_id" value={id} />
                  <input type="hidden" name="request_id" value={item.id} />
                  <input type="hidden" name="status" value={item.status === "open" ? "completed" : "open"} />
                  <button className="hotel-request-action" type="submit">{item.status === "open" ? "Mark completed" : "Reopen"}</button>
                </form>
              </div>) : <div className="hotel-request-empty"><span aria-hidden="true">✓</span><strong>No requests yet</strong><p>Add a request above to keep your team on track.</p></div>}
            </div>
          </>}
        </section>
        <section className="hotel-demo-banner" aria-labelledby="hotel-demo-title">
          <span className="hotel-demo-emblem" aria-hidden="true">✧</span><div><p className="hotel-section-overline">TAKE A LOOK AROUND</p><h2 id="hotel-demo-title">Explore the hotel demo</h2><p>See what’s possible with an example hotel and sample data.</p></div><Link href="/index.html">Open demo <span aria-hidden="true">↗</span></Link>
        </section>
      </section>
    </main>
  );
}

