export const dynamic = "force-dynamic";

import Link from "next/link";
import { UiIcon } from "../ui-icon";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { workspaceExperienceMode } from "@/lib/workspace-experience.mjs";
import { saveHotelProfile } from "./actions";
import { addRequest, updateRequestStatus } from "./request-actions";
import { HotelAssistant } from "./hotel-assistant";
import { saveDailyFigures } from "./daily-actions";
import { saveRoomStatus } from "./housekeeping-actions";
import { addMovement, updateMovement } from "./front-desk-actions";
import { updateRoomOccupancy } from "./occupancy-actions";
import { addMaintenance, updateMaintenance } from "./maintenance-actions";
import { inviteTeammate, revokeInvitation, removeTeammate } from "../team-actions";
import { invitationRoles, teamRoleLabel } from "../team-roles";
import { addFeedback, updateFeedback } from "./feedback-actions";
import { saveReviewLink, removeReviewLink } from "./review-actions";
import { googleReviewUrl } from "./review-link";
import QRCode from "qrcode";
import { TaskBoard } from "./task-board";
import { TeamMessages } from "./team-messages";
import { saveTeammateName } from "./message-actions";
import { TaskNotifications } from "./task-notifications";
import { BusinessWorkspace } from "./business-workspace";

export default async function HotelWorkspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ profile?: string; request?: string; figures?: string; housekeeping?: string; frontdesk?: string; occupancy?: string; maintenance?: string; team?: string; feedback?: string; review?: string; message?: string; assignment?: string; notification?:string }> }) {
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

  const experienceMode = workspaceExperienceMode();
  if (experienceMode) {
    const { data: experience, error: experienceError } = await supabase.rpc(experienceMode === "live" ? "live_workspace_experience" : "sandbox_workspace_experience", { target_workspace: id });
    if (experienceError) throw new Error("Unable to determine workspace experience");
    if (experience !== "hotel" && experience !== "business") notFound();
    if (experience === "business") {
      const status = await searchParams;
      return <BusinessWorkspace workspaceId={id} workspaceName={workspace.name} role={membership.role} userId={user.id} email={user.email ?? ""} teamStatus={status.team} />;
    }
  }
  if (membership.role === "maintenance") redirect(`/workspace/${id}/maintenance`);

  const [status, profileResult, requestsResult, figuresResult, housekeepingResult, frontDeskResult, maintenanceResult, feedbackResult, reviewResult, assignmentResult] = await Promise.all([
    searchParams,
    supabase.from("hotel_profiles").select("city, room_count").eq("workspace_id", id).maybeSingle(),
    supabase.from("hotel_requests").select("id, title, room, status, created_at").eq("workspace_id", id).order("created_at", { ascending: false }),
    supabase.from("hotel_daily_figures").select("figure_date,occupied_rooms,total_rooms,arrivals,departures").eq("workspace_id", id).order("figure_date", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("housekeeping_rooms").select("room,status,occupancy_status,updated_at").eq("workspace_id", id).order("room"),
    supabase.from("front_desk_movements").select("id,room,movement_date,movement_type,status").eq("workspace_id", id).order("movement_date", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("hotel_maintenance").select("id,title,room,status,created_at").eq("workspace_id", id).order("created_at", { ascending: false }),
    supabase.from("guest_feedback").select("id,feedback,room,status,created_at").eq("workspace_id", id).order("created_at", { ascending: false }),
    supabase.from("hotel_review_settings").select("review_url").eq("workspace_id", id).maybeSingle(),
    supabase.from("task_assignments").select("task_type,task_key,assigned_to,due_at").eq("workspace_id", id),
  ]);
  const { data: profile, error: profileError } = profileResult;
  const { data: requests, error: requestsError } = requestsResult;
  const { data: figures, error: figuresError } = figuresResult;
  const { data: rooms, error: housekeepingError } = housekeepingResult;
  const { data: movements, error: frontDeskError } = frontDeskResult;
  const { data: issues, error: maintenanceError } = maintenanceResult;
  const { data: feedbackItems, error: feedbackError } = feedbackResult;
  const { data: reviewSettings, error: reviewError } = reviewResult;
  const reviewUrl = reviewSettings?.review_url ? googleReviewUrl(reviewSettings.review_url) : null;
  let reviewQr: string | null = null;
  if (reviewUrl) {
    try { reviewQr = await QRCode.toDataURL(reviewUrl, { errorCorrectionLevel: "M", margin: 4, width: 360 }); }
    catch { reviewQr = null; }
  }
  const canEdit = ["owner", "admin", "executive_housekeeper", "reception"].includes(membership.role);
  const [teamResult, inviteResult] = canEdit ? await Promise.all([
    supabase.rpc("list_workspace_team_details", { target_workspace: id }),
    supabase.rpc("list_workspace_invitations", { target_workspace: id }),
  ]) : [{ data: null, error: null }, { data: null, error: null }];
  const team: Array<{user_id:string;email:string;role:string;joined_at:string;display_name:string|null}> = teamResult.data ?? [];
  const invites: Array<{id:string;email:string;role:string;created_at:string}> = inviteResult.data ?? [];
  const openRequests = requests?.filter((item) => item.status !== "completed") ?? [];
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
          <a href="#hotel-overview">Overview</a><a href="#tasks">Tasks</a><a href="#task-notifications">Notifications</a><a href="#team-messages">Messages</a><a href="#daily-figures">Daily figures</a><a href="#hotel-requests">Requests</a><a href="#guest-experience">Guest experience</a><a href="#housekeeping">Housekeeping</a><a href="#front-desk">Front desk</a><a href="#maintenance">Maintenance</a><a href="#reports">Reports</a><a href="#team">Team</a><a href="#hotel-details">Hotel details</a><Link href={`/workspace/${id}/agents`}>AI agents</Link><Link href="/index.html">View demo</Link>
        </nav>
        <section id="hotel-overview" aria-labelledby="hotel-overview-title">
          <div className="hotel-dashboard-section-heading"><div><p className="hotel-dashboard-overline">OVERVIEW</p><h2 id="hotel-overview-title">Your hotel at a glance</h2></div><span className="hotel-data-badge">YOUR WORKSPACE</span></div>
          <div className="hotel-metrics">
            <article className="hotel-metric"><div className="hotel-metric-top"><span>OCCUPANCY</span><span className="hotel-metric-icon is-violet" aria-hidden="true"><UiIcon name="chart" /></span></div>{figures && !figuresError ? <><strong>{Math.round(figures.occupied_rooms / figures.total_rooms * 100)}%</strong><p>{figures.occupied_rooms} of {figures.total_rooms} rooms · Manual · {figures.figure_date}</p></> : <><strong className="hotel-metric-unavailable">{figuresError ? "Unavailable" : "Not entered"}</strong><p>{figuresError ? "Daily figures need setup" : "Add your daily figures below"}</p></>}</article>
            <article className="hotel-metric"><div className="hotel-metric-top"><span>ARRIVALS</span><span className="hotel-metric-icon is-blue" aria-hidden="true"><UiIcon name="arrival" /></span></div>{figures && !figuresError ? <><strong>{figures.arrivals}</strong><p>Manual · {figures.figure_date}{figures.departures != null ? ` · ${figures.departures} departures` : ""}</p></> : <><strong className="hotel-metric-unavailable">{figuresError ? "Unavailable" : "Not entered"}</strong><p>{figuresError ? "Daily figures need setup" : "Add your daily figures below"}</p></>}</article>
            <article className="hotel-metric"><div className="hotel-metric-top"><span>OPEN REQUESTS</span><span className="hotel-metric-icon is-amber" aria-hidden="true"><UiIcon name="list" /></span></div><strong>{requestsError ? "Unavailable" : openRequests.length}</strong><p>{requestsError ? "Couldn’t load requests" : `${completedRequests.length} completed`}</p></article>
            <article className="hotel-metric"><div className="hotel-metric-top"><span>GUEST SATISFACTION</span><span className="hotel-metric-icon" aria-hidden="true"><UiIcon name="star" /></span></div><strong className="hotel-metric-unavailable">Not connected</strong><p>Guest feedback isn’t connected yet</p></article>
          </div>
        </section>
        <div className="hotel-dashboard-panels">
          <HotelAssistant workspaceId={id} roomCount={profile?.room_count ?? null} roomsAvailable={!profileError} requestTitles={openRequests.map(item => item.title)} requestsAvailable={!requestsError} figures={figuresError ? null : figures} figuresAvailable={!figuresError} />
          <section className="hotel-dashboard-panel" aria-labelledby="hotel-attention-title"><div className="hotel-panel-heading"><span className="hotel-panel-icon is-amber" aria-hidden="true">!</span><div><h2 id="hotel-attention-title">Needs your attention</h2><p>Open requests for this hotel</p></div></div>
            {requestsError ? <p className="hotel-panel-message">Requests couldn’t be loaded right now.</p> : openRequests.length ? <ul className="hotel-attention-list">{openRequests.slice(0, 3).map(item => <li key={item.id}><span aria-hidden="true">◉</span><strong>{item.title}</strong><span>{item.status === "in_progress" ? "In progress" : "Open"}</span></li>)}</ul> : <p className="hotel-panel-message">No open requests. You’re all caught up.</p>}
            <a className="hotel-panel-link" href="#hotel-requests">Manage requests <span aria-hidden="true">→</span></a>
          </section>
        </div>
        <TaskBoard id={id} userId={user.id} manager={canEdit} requests={requests ?? []} rooms={rooms ?? []} issues={issues ?? []} assignments={assignmentResult.data ?? []} people={team} requestError={!!requestsError} roomError={!!housekeepingError} issueError={!!maintenanceError} assignmentError={!!assignmentResult.error} peopleError={!!teamResult.error} status={status.assignment} />
        <TaskNotifications id={id} userId={user.id} status={status.notification} />
        <TeamMessages id={id} userId={user.id} manager={canEdit} status={status.message} />
        <section id="daily-figures" className="hotel-detail-section" aria-labelledby="daily-figures-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="chart" /></span><div><p className="hotel-section-overline">MANUAL HOTEL DATA</p><h2 id="daily-figures-title">Daily figures</h2><p>Enter your hotel’s figures for a specific date. The dashboard shows the latest date saved.</p></div><span className="hotel-section-badge">MANUAL ENTRY</span></div>
          {figuresError ? <p className="hotel-section-message">Daily figures are unavailable. Please try again later.</p> : <>
            {figures && <p className="hotel-section-message">Latest saved date: <strong>{figures.figure_date}</strong>. Saving the same date updates its figures.</p>}
            {status.figures === "saved" && <p className="workspace-notice" role="status">Daily figures saved.</p>}
            {status.figures === "rooms" && <p className="workspace-error" role="alert">First add a room count greater than zero in Hotel details.</p>}
            {status.figures === "occupied" && <p className="workspace-error" role="alert">Occupied rooms cannot be more than your total room count.</p>}
            {(status.figures === "invalid" || status.figures === "error") && <p className="workspace-error" role="alert">Couldn’t save daily figures. Check the date and numbers, then try again.</p>}
            {canEdit ? <form action={saveDailyFigures} className="hotel-detail-form">
              <input type="hidden" name="workspace_id" value={id} />
              <div className="hotel-detail-fields hotel-figure-fields">
                <div><label htmlFor="figure-date">Date</label><input id="figure-date" name="figure_date" type="date" min="2000-01-01" max="2100-12-31" defaultValue={figures?.figure_date ?? undefined} required /></div>
                <div><label htmlFor="occupied-rooms">Occupied rooms</label><input id="occupied-rooms" name="occupied_rooms" type="number" min="0" max="100000" defaultValue={figures?.occupied_rooms ?? undefined} required placeholder="e.g. 32" /></div>
                <div><label htmlFor="arrival-count">Expected arrivals</label><input id="arrival-count" name="arrivals" type="number" min="0" max="100000" defaultValue={figures?.arrivals ?? undefined} required placeholder="e.g. 8" /></div>
                <div><label htmlFor="departure-count">Expected departures <span className="hotel-field-optional">(optional)</span></label><input id="departure-count" name="departures" type="number" min="0" max="100000" defaultValue={figures?.departures ?? undefined} placeholder="e.g. 5" /></div>
              </div>
              <div className="hotel-form-footer"><p>Uses the room count saved in Hotel details. These figures are not live.</p><button className="hotel-form-save" type="submit">Save daily figures <span aria-hidden="true">→</span></button></div>
            </form> : <p className="hotel-section-message">Only workspace owners and admins can edit these figures.</p>}
          </>}
        </section>
        <section id="hotel-details" className="hotel-detail-section" aria-labelledby="hotel-details-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="building" /></span><div><p className="hotel-section-overline">YOUR PROPERTY</p><h2 id="hotel-details-title">Hotel details</h2><p>Keep the essentials for {workspace.name} up to date.</p></div><span className="hotel-section-badge">YOUR WORKSPACE</span></div>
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
          <div className="hotel-section-title"><span className="hotel-section-emblem is-amber" aria-hidden="true"><UiIcon name="list" /></span><div><p className="hotel-section-overline">YOUR TEAM’S WORK</p><h2 id="hotel-requests-title">Hotel requests</h2><p>Track what needs attention at your hotel.</p></div>{!requestsError && <span className="hotel-section-badge">{openRequests.length} OPEN</span>}</div>
          {requestsError ? <p className="hotel-section-message">Requests could not be loaded. Please try again later.</p> : <>
            {(status.request === "error" || status.request === "invalid") && <p className="workspace-error" role="alert">Couldn’t save the request. Check your entry and try again.</p>}
            {status.request === "added" && <p className="workspace-notice" role="status">Request added.</p>}
            {status.request === "updated" && <p className="workspace-notice" role="status">Request updated.</p>}
            <form action={addRequest} className="hotel-request-add">
              <input type="hidden" name="workspace_id" value={id} />
              <label htmlFor="request-title">What does the guest need?</label>
              <div className="hotel-request-fields"><input id="request-title" name="title" maxLength={200} required placeholder="e.g. Extra towels" /><label htmlFor="request-room">Room (optional)<input id="request-room" name="room" maxLength={40} placeholder="e.g. 215" /></label><button type="submit"><span aria-hidden="true">＋</span> Add request</button></div>
            </form>
            <div className="hotel-request-list-heading"><h3>All requests</h3><span>{requests?.length ?? 0} total</span></div>
            <div className="hotel-request-list">
              {requests?.length ? requests.map((item) => <div className="hotel-request-item" key={item.id}>
                <span className={`hotel-request-icon${item.status === "completed" ? " is-done" : ""}`} aria-hidden="true">{item.status === "completed" ? "✓" : "!"}</span>
                <div className="hotel-request-copy"><strong>{item.title}</strong><span className={item.status === "completed" ? "is-done" : ""}>{item.room ? `Room ${item.room} · ` : ""}{item.status === "completed" ? "Completed" : item.status === "in_progress" ? "In progress" : "Open"}</span></div>
                <form action={updateRequestStatus}>
                  <input type="hidden" name="workspace_id" value={id} />
                  <input type="hidden" name="request_id" value={item.id} />
                  <label className="hotel-request-status-label">Status <select name="status" defaultValue={item.status} aria-label={`Status for ${item.title}`}><option value="open">Open</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label>
                  <button className="hotel-request-action" type="submit">Update</button>
                </form>
              </div>) : <div className="hotel-request-empty"><span aria-hidden="true">✓</span><strong>No requests yet</strong><p>Add a request above to keep your team on track.</p></div>}
            </div>
          </>}
        </section>
        <section id="guest-experience" className="hotel-detail-section" aria-labelledby="guest-experience-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="star" /></span><div><p className="hotel-section-overline">YOUR GUESTS</p><h2 id="guest-experience-title">Guest experience</h2><p>Record guest feedback and follow up with your team.</p></div>{!feedbackError && <span className="hotel-section-badge">{feedbackItems?.filter(item => item.status !== "resolved").length ?? 0} ACTIVE</span>}</div>
          <div className="google-review-panel" aria-labelledby="google-review-title">
            <div className="google-review-copy"><p className="hotel-section-overline">GOOGLE REVIEWS</p><h3 id="google-review-title">Share your review link</h3><p>Guests can scan your QR code or open your link to write their own review on Google.</p>
              {reviewError ? <p className="workspace-error">Google review link could not be loaded. Please try again later.</p> : <>
                {status.review === "saved" && <p className="workspace-notice" role="status">Google review link saved.</p>}
                {status.review === "removed" && <p className="workspace-notice" role="status">Google review link removed.</p>}
                {status.review === "invalid" && <p className="workspace-error" role="alert">Enter a Google review link beginning with https://. Copy it from your Google Business Profile.</p>}
                {status.review === "error" && <p className="workspace-error" role="alert">Couldn’t update the link. Please try again.</p>}
                {reviewSettings?.review_url && !reviewUrl && <p className="workspace-error">The saved link isn’t a supported Google review link. A manager can replace it.</p>}
                {canEdit && <form action={saveReviewLink} className="google-review-form"><input type="hidden" name="workspace_id" value={id} /><label htmlFor="google-review-url">Google review link</label><input id="google-review-url" name="review_url" type="url" required maxLength={2048} defaultValue={reviewUrl ?? ""} placeholder="https://g.page/..." /><button className="hotel-form-save" type="submit">Save review link</button></form>}
                {!reviewUrl && !canEdit && <p className="housekeeping-hint">Ask a manager to add the hotel’s Google review link.</p>}
                <a className="google-review-help" href="https://support.google.com/business/answer/16816815" target="_blank" rel="noopener noreferrer">How to find your Google review link ↗</a>
                {reviewUrl && <div className="google-review-links"><a href={reviewUrl} target="_blank" rel="noopener noreferrer">Open Google review page ↗</a>{canEdit && <form action={removeReviewLink}><input type="hidden" name="workspace_id" value={id} /><button type="submit">Remove link</button></form>}</div>}
              </>}
            </div>
            {reviewUrl && <div className="google-review-qr">{reviewQr ? <><img src={reviewQr} alt="QR code for the hotel’s Google review page" width={180} height={180} /><a href={reviewQr} download="google-review-qr.png">Download QR code</a></> : <p>QR code could not be generated. The review link is still available.</p>}</div>}
          </div>
          {feedbackError ? <p className="hotel-section-message">Guest feedback could not be loaded. Please try again later.</p> : <>
            {(status.feedback === "added" || status.feedback === "updated") && <p className="workspace-notice" role="status">Guest feedback saved.</p>}
            {(status.feedback === "invalid" || status.feedback === "error") && <p className="workspace-error" role="alert">Couldn’t save the feedback. Check the details and try again.</p>}
            <form action={addFeedback} className="hotel-request-add"><input type="hidden" name="workspace_id" value={id} /><label htmlFor="guest-feedback">What did the guest say?</label><div className="hotel-request-fields"><input id="guest-feedback" name="feedback" maxLength={500} required placeholder="e.g. Guest suggested more breakfast options" /><label htmlFor="feedback-room">Room (optional)<input id="feedback-room" name="room" maxLength={40} placeholder="e.g. 205" /></label><button type="submit">＋ Add feedback</button></div></form>
            <p className="housekeeping-hint">Feedback is added manually by your team and does not calculate a guest satisfaction score.</p>
            <div className="hotel-request-list-heading"><h3>Guest feedback</h3><span>{feedbackItems?.length ?? 0} total</span></div>
            {feedbackItems?.length ? feedbackItems.map(item => <div className="hotel-request-item" key={item.id}><span className={`hotel-request-icon${item.status === "resolved" ? " is-done" : ""}`} aria-hidden="true">{item.status === "resolved" ? "✓" : "☆"}</span><div className="hotel-request-copy"><strong>{item.feedback}</strong><span className={item.status === "resolved" ? "is-done" : ""}>{item.room ? `Room ${item.room} · ` : ""}{item.status === "resolved" ? "Resolved" : item.status === "in_progress" ? "In progress" : "New"}</span></div><form action={updateFeedback}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="feedback_id" value={item.id} /><label className="hotel-request-status-label">Status<select name="status" defaultValue={item.status} aria-label={`Status for feedback: ${item.feedback}`}><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label><button className="hotel-request-action" type="submit">Update</button></form></div>) : <div className="hotel-request-empty"><strong>No feedback yet</strong><p>Add guest feedback above to keep your team informed.</p></div>}
          </>}
        </section>
        <section id="housekeeping" className="hotel-detail-section" aria-labelledby="housekeeping-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="building" /></span><div><p className="hotel-section-overline">YOUR HOTEL TEAM</p><h2 id="housekeeping-title">Housekeeping</h2><p>Keep track of each room’s cleaning status. Rooms are added and updated manually.</p></div><span className="hotel-section-badge">{rooms?.filter(room => room.status === "needs_cleaning").length ?? 0} NEED CLEANING</span></div>
          {housekeepingError ? <p className="hotel-section-message">Housekeeping could not be loaded. Please try again later.</p> : <>
            {status.housekeeping === "saved" && <p className="workspace-notice" role="status">Room status saved.</p>}
            {(status.housekeeping === "invalid" || status.housekeeping === "error") && <p className="workspace-error" role="alert">Couldn’t save the room. Check the room number and try again.</p>}
            <form action={saveRoomStatus} className="housekeeping-add">
              <input type="hidden" name="workspace_id" value={id} />
              <label>Room number<input name="room" maxLength={40} required placeholder="e.g. 205" /></label>
              <label>Cleaning status<select name="status" defaultValue="needs_cleaning"><option value="needs_cleaning">Needs cleaning</option><option value="in_progress">In progress</option><option value="clean">Clean</option></select></label>
              <button type="submit">Save room</button>
            </form>
            <p className="housekeeping-hint">Enter the same room number to update its status. Cleaning status is separate from occupancy.</p>
            <div className="hotel-request-list-heading"><h3>Rooms tracked</h3><span>{rooms?.length ?? 0} rooms</span></div>
            {rooms?.length ? rooms.map(room => <div className="hotel-request-item" key={room.room}>
              <span className={`hotel-request-icon${room.status === "clean" ? " is-done" : ""}`} aria-hidden="true">{room.status === "clean" ? "✓" : "◇"}</span>
              <div className="hotel-request-copy"><strong>Room {room.room}</strong><span className={room.status === "clean" ? "is-done" : ""}>{room.status === "clean" ? "Clean" : room.status === "in_progress" ? "In progress" : "Needs cleaning"}</span></div>
              <form action={saveRoomStatus}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="room" value={room.room} /><label className="hotel-request-status-label">Status<select name="status" defaultValue={room.status} aria-label={`Cleaning status for room ${room.room}`}><option value="needs_cleaning">Needs cleaning</option><option value="in_progress">In progress</option><option value="clean">Clean</option></select></label><button className="hotel-request-action" type="submit">Update</button></form>
            </div>) : <div className="hotel-request-empty"><strong>No rooms tracked yet</strong><p>Add a room above to get started.</p></div>}
          </>}
        </section>
        <section id="front-desk" className="hotel-detail-section" aria-labelledby="front-desk-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="arrival" /></span><div><p className="hotel-section-overline">YOUR HOTEL TEAM</p><h2 id="front-desk-title">Front desk</h2><p>Manually record arrivals and departures by room and date.</p></div></div>
          <div className="frontdesk-maintenance-overview" aria-labelledby="frontdesk-maintenance-title">
            <div className="frontdesk-room-heading"><div><p className="hotel-section-overline">REPAIRS TO WATCH</p><h3 id="frontdesk-maintenance-title">Active maintenance</h3><p>Open and in-progress issues from this hotel.</p></div><a href="#maintenance">Manage issues →</a></div>
            {maintenanceError ? <p className="housekeeping-hint" role="status">Maintenance issues could not be loaded.</p> : (issues?.filter(issue => issue.status !== "resolved").length ?? 0) > 0 ? <ul className="frontdesk-issue-list">{issues?.filter(issue => issue.status !== "resolved").map(issue => <li key={issue.id}><span aria-hidden="true">!</span><div><strong>{issue.room ? `Room ${issue.room} · ` : "Hotel · "}{issue.title}</strong><small>{issue.status === "in_progress" ? "In progress" : "Open"}</small></div></li>)}</ul> : <p className="housekeeping-hint">No open or in-progress maintenance issues.</p>}
          </div>
          <div className="frontdesk-room-overview" aria-labelledby="frontdesk-rooms-title">
            <div className="frontdesk-room-heading"><div><p className="hotel-section-overline">YOUR HOTEL ROOMS</p><h3 id="frontdesk-rooms-title">Room overview</h3><p>Cleaning, occupancy and active maintenance for rooms tracked in this hotel.</p></div><a href="#housekeeping">Manage rooms →</a></div>
            {status.occupancy === "saved" && <p className="workspace-notice" role="status">Room occupancy saved.</p>}
            {(status.occupancy === "invalid" || status.occupancy === "error") && <p className="workspace-error" role="alert">Couldn’t update room occupancy. Please try again.</p>}
            {housekeepingError ? <p className="housekeeping-hint" role="status">Room statuses could not be loaded.</p> : rooms?.length ? <>
              <div className="frontdesk-room-summary" aria-label="Room cleaning totals"><span>{rooms.filter(room => room.status === "clean").length} clean</span><span>{rooms.filter(room => room.status === "in_progress").length} in progress</span><span>{rooms.filter(room => room.status === "needs_cleaning").length} need cleaning</span></div>
              <ul className="frontdesk-room-grid">{rooms.map(room => {
                const activeIssues = issues?.filter(issue => issue.room === room.room && issue.status !== "resolved") ?? [];
                return <li key={room.room}><strong>Room {room.room}</strong><span className={`frontdesk-room-status is-${room.status}`}>Cleaning: {room.status === "clean" ? "Clean" : room.status === "in_progress" ? "In progress" : "Needs cleaning"}</span><span className="frontdesk-room-occupancy">Occupancy: {room.occupancy_status === "vacant" ? "Vacant" : room.occupancy_status === "occupied" ? "Occupied" : "Not recorded"}</span>
                  {maintenanceError ? <span className="frontdesk-maintenance-unknown">Maintenance unavailable</span> : activeIssues.length > 0 ? <div className="frontdesk-maintenance-alert"><strong>⚠ {activeIssues.length} active {activeIssues.length === 1 ? "issue" : "issues"}</strong><ul>{activeIssues.map(issue => <li key={issue.id}>{issue.title} · {issue.status === "in_progress" ? "In progress" : "Open"}</li>)}</ul><a href="#maintenance">View maintenance →</a></div> : <span className="frontdesk-maintenance-clear">No active maintenance issues</span>}
                  <form action={updateRoomOccupancy}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="room" value={room.room} /><label className="hotel-request-status-label">Set occupancy<select name="occupancy_status" defaultValue={room.occupancy_status ?? "unknown"} aria-label={`Occupancy for room ${room.room}`}><option value="unknown">Not recorded</option><option value="vacant">Vacant</option><option value="occupied">Occupied</option></select></label><button className="hotel-request-action" type="submit">Save</button></form></li>;
              })}</ul>
            </> : <p className="housekeeping-hint">No rooms are tracked yet. Add rooms under Housekeeping to see them here.</p>}
            <p className="housekeeping-hint">Only rooms added to housekeeping appear here. Occupancy can be changed manually or by completing a check-in or check-out; daily figures are separate.</p>
          </div>
          {frontDeskError ? <p className="hotel-section-message">Front desk records could not be loaded. Please try again later.</p> : <>
            {(status.frontdesk === "added" || status.frontdesk === "updated") && <p className="workspace-notice" role="status">Front desk record saved.</p>}
            {(status.frontdesk === "invalid" || status.frontdesk === "error") && <p className="workspace-error" role="alert">Couldn’t save the record. Check the room and date, then try again.</p>}
            {status.frontdesk === "room" && <p className="workspace-error" role="alert">Add this room in Housekeeping before completing its check-in.</p>}
            <form action={addMovement} className="housekeeping-add frontdesk-add">
              <input type="hidden" name="workspace_id" value={id} />
              <label>Room number<input name="room" maxLength={40} required placeholder="e.g. 205" /></label>
              <label>Date<input type="date" name="movement_date" min="2000-01-01" max="2100-12-31" required /></label>
              <label>Type<select name="movement_type" defaultValue="arrival"><option value="arrival">Arrival / check-in</option><option value="departure">Departure / check-out</option></select></label>
              <button type="submit">Add record</button>
            </form>
            <p className="housekeeping-hint">Completing a check-in marks the room occupied. Completing a check-out marks it vacant and needing cleaning. Add rooms in Housekeeping before check-in. Daily figures are separate.</p>
            <div className="hotel-request-list-heading"><h3>Arrivals and departures</h3><span>{movements?.length ?? 0} records</span></div>
            {movements?.length ? movements.map(item => <div className="hotel-request-item" key={item.id}>
              <span className={`hotel-request-icon${item.status === "completed" ? " is-done" : ""}`} aria-hidden="true">{item.status === "completed" ? "✓" : "↗"}</span>
              <div className="hotel-request-copy"><strong>Room {item.room} · {item.movement_type === "arrival" ? "Arrival" : "Departure"}</strong><span className={item.status === "completed" ? "is-done" : ""}>{item.movement_date} · {item.status === "completed" ? "Completed" : "Expected"}</span><span className="frontdesk-cleaning-status">{housekeepingError ? "Cleaning status unavailable" : (() => { const room = rooms?.find(entry => entry.room === item.room); return room ? `Housekeeping: ${room.status === "clean" ? "Clean" : room.status === "in_progress" ? "In progress" : "Needs cleaning"}` : "Housekeeping: Not recorded"; })()}</span></div>
              <form action={updateMovement}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="movement_id" value={item.id} /><input type="hidden" name="status" value={item.status === "expected" ? "completed" : "expected"} /><button className="hotel-request-action" type="submit">{item.status === "expected" ? "Mark completed" : "Reopen"}</button></form>
            </div>) : <div className="hotel-request-empty"><strong>No arrivals or departures yet</strong><p>Add a room and date above to get started.</p></div>}
          </>}
        </section>
        <section id="maintenance" className="hotel-detail-section" aria-labelledby="maintenance-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem is-amber" aria-hidden="true"><UiIcon name="list" /></span><div><p className="hotel-section-overline">YOUR HOTEL TEAM</p><h2 id="maintenance-title">Maintenance</h2><p>Keep track of repairs and issues in your hotel.</p></div>{!maintenanceError && <span className="hotel-section-badge">{issues?.filter(issue => issue.status !== "resolved").length ?? 0} ACTIVE</span>}</div>
          {maintenanceError ? <p className="hotel-section-message">Maintenance could not be loaded. Please try again later.</p> : <>
            {(status.maintenance === "added" || status.maintenance === "updated") && <p className="workspace-notice" role="status">Maintenance issue saved.</p>}
            {(status.maintenance === "invalid" || status.maintenance === "error") && <p className="workspace-error" role="alert">Couldn’t save the issue. Check the details and try again.</p>}
            <form action={addMaintenance} className="hotel-request-add"><input type="hidden" name="workspace_id" value={id} /><label htmlFor="maintenance-issue">What needs repairing?</label><div className="hotel-request-fields"><input id="maintenance-issue" name="title" maxLength={200} required placeholder="e.g. Air conditioning not working" /><label htmlFor="maintenance-room">Room (optional)<input id="maintenance-room" name="room" maxLength={40} placeholder="e.g. 205" /></label><button type="submit">＋ Add issue</button></div></form>
            <p className="housekeeping-hint">Issues are recorded manually. Adding an issue does not change room availability.</p>
            <div className="hotel-request-list-heading"><h3>All maintenance issues</h3><span>{issues?.length ?? 0} total</span></div>
            {issues?.length ? issues.map(issue => <div className="hotel-request-item" key={issue.id}><span className={`hotel-request-icon${issue.status === "resolved" ? " is-done" : ""}`} aria-hidden="true">{issue.status === "resolved" ? "✓" : "!"}</span><div className="hotel-request-copy"><strong>{issue.title}</strong><span className={issue.status === "resolved" ? "is-done" : ""}>{issue.room ? `Room ${issue.room} · ` : ""}{issue.status === "resolved" ? "Resolved" : issue.status === "in_progress" ? "In progress" : "Open"}</span></div><form action={updateMaintenance}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="issue_id" value={issue.id} /><label className="hotel-request-status-label">Status<select name="status" defaultValue={issue.status} aria-label={`Status for ${issue.title}`}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label><button className="hotel-request-action" type="submit">Update</button></form></div>) : <div className="hotel-request-empty"><strong>No maintenance issues yet</strong><p>Add an issue above to keep your team informed.</p></div>}
          </>}
        </section>
        <section id="reports" className="hotel-detail-section" aria-labelledby="reports-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="chart" /></span><div><p className="hotel-section-overline">YOUR HOTEL AT A GLANCE</p><h2 id="reports-title">Reports</h2><p>A current summary of information entered by your hotel team.</p></div><span className="hotel-section-badge">MANUAL DATA</span></div>
          <div className="reports-grid">
            <article className="reports-card"><p>ROOM OCCUPANCY</p><h3>{housekeepingError ? "Unavailable" : `${rooms?.length ?? 0} tracked rooms`}</h3>{housekeepingError ? <p>Room statuses could not be loaded.</p> : <dl><div><dt>Occupied</dt><dd>{rooms?.filter(room => room.occupancy_status === "occupied").length ?? 0}</dd></div><div><dt>Vacant</dt><dd>{rooms?.filter(room => room.occupancy_status === "vacant").length ?? 0}</dd></div><div><dt>Not recorded</dt><dd>{rooms?.filter(room => !room.occupancy_status).length ?? 0}</dd></div></dl>}<a href="#front-desk">View room overview →</a></article>
            <article className="reports-card"><p>HOUSEKEEPING</p><h3>{housekeepingError ? "Unavailable" : `${rooms?.filter(room => room.status === "needs_cleaning").length ?? 0} need cleaning`}</h3>{housekeepingError ? <p>Cleaning statuses could not be loaded.</p> : <dl><div><dt>In progress</dt><dd>{rooms?.filter(room => room.status === "in_progress").length ?? 0}</dd></div><div><dt>Clean</dt><dd>{rooms?.filter(room => room.status === "clean").length ?? 0}</dd></div></dl>}<a href="#housekeeping">View housekeeping →</a></article>
            <article className="reports-card"><p>GUEST REQUESTS</p><h3>{requestsError ? "Unavailable" : `${openRequests.length} active`}</h3>{requestsError ? <p>Requests could not be loaded.</p> : <dl><div><dt>Open</dt><dd>{requests?.filter(item => item.status === "open").length ?? 0}</dd></div><div><dt>In progress</dt><dd>{requests?.filter(item => item.status === "in_progress").length ?? 0}</dd></div><div><dt>Completed</dt><dd>{completedRequests.length}</dd></div></dl>}<a href="#hotel-requests">View requests →</a></article>
            <article className="reports-card"><p>MAINTENANCE</p><h3>{maintenanceError ? "Unavailable" : `${issues?.filter(issue => issue.status !== "resolved").length ?? 0} active`}</h3>{maintenanceError ? <p>Maintenance issues could not be loaded.</p> : <dl><div><dt>Open</dt><dd>{issues?.filter(issue => issue.status === "open").length ?? 0}</dd></div><div><dt>In progress</dt><dd>{issues?.filter(issue => issue.status === "in_progress").length ?? 0}</dd></div><div><dt>Resolved</dt><dd>{issues?.filter(issue => issue.status === "resolved").length ?? 0}</dd></div></dl>}<a href="#maintenance">View maintenance →</a></article>
            <article className="reports-card"><p>GUEST FEEDBACK</p><h3>{feedbackError ? "Unavailable" : `${feedbackItems?.filter(item => item.status !== "resolved").length ?? 0} active`}</h3>{feedbackError ? <p>Guest feedback could not be loaded.</p> : <dl><div><dt>New</dt><dd>{feedbackItems?.filter(item => item.status === "new").length ?? 0}</dd></div><div><dt>In progress</dt><dd>{feedbackItems?.filter(item => item.status === "in_progress").length ?? 0}</dd></div><div><dt>Resolved</dt><dd>{feedbackItems?.filter(item => item.status === "resolved").length ?? 0}</dd></div></dl>}<a href="#guest-experience">View feedback →</a></article>
          </div>
          <p className="housekeeping-hint">Room counts cover only rooms added to Housekeeping. These are current statuses, not a history or a live booking-system report. Daily figures are entered separately.</p>
        </section>
        <section id="team" className="hotel-detail-section" aria-labelledby="team-title">
          <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true"><UiIcon name="agents" /></span><div><p className="hotel-section-overline">YOUR HOTEL TEAM</p><h2 id="team-title">Team access</h2><p>Invite the people who work at this hotel.</p></div><span className="hotel-section-badge">TEAM ACCESS</span></div>
          {status.team === "joined" && <p className="workspace-notice" role="status">You joined this workspace.</p>}
          {canEdit ? teamResult.error || inviteResult.error ? <p className="hotel-section-message">Team access is unavailable. Please try again later.</p> : <>
            {status.team === "invited" && <p className="workspace-notice" role="status">Invitation saved. Ask your teammate to sign in with the invited email and accept it on their workspace page.</p>}
            {status.team === "revoked" && <p className="workspace-notice" role="status">Invitation cancelled.</p>}
            {status.team === "removed" && <p className="workspace-notice" role="status">Team member removed from this workspace.</p>}
            {status.team === "name-saved" && <p className="workspace-notice" role="status">Team member name saved.</p>}
            {status.team === "name-error" && <p className="workspace-error" role="alert">Couldn’t save that name. Check it and try again.</p>}
            {status.team === "duplicate" && <p className="workspace-error" role="alert">This person is already a member or has a pending invitation.</p>}
            {status.team === "limit" && <p className="workspace-error" role="alert">Your plan’s team limit has been reached. Pending invitations count toward the limit.</p>}
            {(status.team === "invalid" || status.team === "error") && <p className="workspace-error" role="alert">Couldn’t save the invitation. Check the email and try again.</p>}
            <form action={inviteTeammate} className="housekeeping-add"><input type="hidden" name="workspace_id" value={id} /><label>Teammate’s email<input name="email" type="email" maxLength={254} required placeholder="name@example.com" /></label><label>Role<select name="role" defaultValue="member">{invitationRoles.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}</select></label><button type="submit">Create invitation</button></form>
            <p className="housekeeping-hint">Managers, Executive Housekeepers and Reception have full manager access, including invitations. Maintenance can only access maintenance. Invitations appear after your teammate signs in with their verified email; no invitation email is sent. Your plan’s team limit includes the owner and pending invitations.</p>
            <div className="hotel-request-list-heading"><h3>Team members</h3><span>{team.length} members</span></div>
            <p className="housekeeping-hint">Add a name for each teammate to make them easy to find in messages. Only people who have accepted an invitation appear here.</p>
            {team.map(member => <div className="hotel-request-item team-member-row" key={member.user_id}><div className="hotel-request-copy"><strong>{member.display_name || member.email}</strong><span>{member.display_name ? `${member.email} · ` : ""}{teamRoleLabel(member.role)}</span></div>{(member.role !== "owner" || membership.role === "owner") && <form action={saveTeammateName}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="user_id" value={member.user_id} /><label className="hotel-request-status-label">Name<input name="display_name" maxLength={80} required defaultValue={member.display_name ?? ""} placeholder="Add name" aria-label={`Name for ${member.email}`} /></label><button className="hotel-request-action" type="submit">Save name</button></form>}{member.user_id !== user.id && member.role !== "owner" && (membership.role === "owner" || ["member","maintenance"].includes(member.role)) && <form action={removeTeammate}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="user_id" value={member.user_id} /><button className="hotel-request-action" type="submit">Remove access</button></form>}</div>)}
            <div className="hotel-request-list-heading"><h3>Pending invitations</h3><span>{invites.length} pending</span></div>
            {invites.length ? invites.map(invite => <div className="hotel-request-item" key={invite.id}><div className="hotel-request-copy"><strong>{invite.email}</strong><span>{teamRoleLabel(invite.role)}</span></div><form action={revokeInvitation}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="invitation_id" value={invite.id} /><button className="hotel-request-action" type="submit">Cancel invitation</button></form></div>) : <p className="housekeeping-hint">No pending invitations.</p>}
          </> : <p className="hotel-section-message">Your workspace owner or manager can manage team invitations.</p>}
        </section>
        <section className="hotel-demo-banner" aria-labelledby="hotel-demo-title">
          <span className="hotel-demo-emblem" aria-hidden="true">✧</span><div><p className="hotel-section-overline">TAKE A LOOK AROUND</p><h2 id="hotel-demo-title">Explore the hotel demo</h2><p>See what’s possible with an example hotel and sample data.</p></div><Link href="/index.html">Open demo <span aria-hidden="true">↗</span></Link>
        </section>
      </section>
    </main>
  );
}



