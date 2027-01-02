export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { workspaceExperienceMode } from "@/lib/workspace-experience.mjs";
import { addMaintenance, updateMaintenance } from "../maintenance-actions";
import { TaskBoard } from "../task-board";
import { TeamMessages } from "../team-messages";
import { TaskNotifications } from "../task-notifications";

export default async function MaintenancePage({ params, searchParams }: { params: Promise<{id:string}>; searchParams: Promise<{maintenance?:string;message?:string;notification?:string}> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const experienceMode = workspaceExperienceMode();
  if (experienceMode) {
    const { data: experience, error: experienceError } = await supabase.rpc(experienceMode === "live" ? "live_workspace_experience" : "sandbox_workspace_experience", { target_workspace: id });
    if (experienceError) throw new Error("Unable to determine workspace experience");
    if (experience !== "hotel") redirect(`/workspace/${id}`);
  }
  const [{ data: membership }, { data: workspace }, { data: issues, error }, assignments, status] = await Promise.all([
    supabase.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
    supabase.from("hotel_maintenance").select("id,title,room,status,created_at").eq("workspace_id", id).order("created_at", { ascending: false }),
    supabase.from("task_assignments").select("task_type,task_key,assigned_to,due_at").eq("workspace_id", id),
    searchParams,
  ]);
  if (!membership || !workspace) notFound();
  if (membership.role !== "maintenance") redirect(`/workspace/${id}#maintenance`);
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="yokubo-brand" href="/workspace"><span className="yokubo-mark">y</span><span>YOKUBO</span></Link><span className="workspace-account">{user.email}</span></header>
    <section className="workspace-content hotel-dashboard"><Link className="hotel-dashboard-back" href="/workspace">← All workspaces</Link>
      <TaskBoard id={id} userId={user.id} manager={false} requests={[]} rooms={[]} issues={issues ?? []} assignments={assignments.data ?? []} people={[]} requestError={false} roomError={false} issueError={!!error} assignmentError={!!assignments.error} peopleError={false} maintenanceOnly />
      <TaskNotifications id={id} userId={user.id} status={status.notification} />
      <TeamMessages id={id} userId={user.id} manager={false} status={status.message} />
      <section id="maintenance" className="hotel-detail-section" aria-labelledby="maintenance-title">
        <div className="hotel-section-title"><span className="hotel-section-emblem is-amber" aria-hidden="true">◇</span><div><p className="hotel-section-overline">{workspace.name}</p><h1 id="maintenance-title">Maintenance</h1><p>Keep track of repairs and issues in your hotel.</p></div></div>
        {error ? <p className="hotel-section-message">Maintenance could not be loaded. Please try again later.</p> : <>
          {(status.maintenance === "added" || status.maintenance === "updated") && <p className="workspace-notice" role="status">Maintenance issue saved.</p>}
          {(status.maintenance === "invalid" || status.maintenance === "error") && <p className="workspace-error" role="alert">Couldn’t save the issue. Check the details and try again.</p>}
          <form action={addMaintenance} className="hotel-request-add"><input type="hidden" name="workspace_id" value={id} /><label htmlFor="maintenance-issue">What needs repairing?</label><div className="hotel-request-fields"><input id="maintenance-issue" name="title" maxLength={200} required placeholder="e.g. Air conditioning not working" /><label htmlFor="maintenance-room">Room (optional)<input id="maintenance-room" name="room" maxLength={40} placeholder="e.g. 205" /></label><button type="submit">＋ Add issue</button></div></form>
          <div className="hotel-request-list-heading"><h2>Maintenance issues</h2><span>{issues?.length ?? 0} total</span></div>
          {issues?.length ? issues.map(issue => <div className="hotel-request-item" key={issue.id}><span className={`hotel-request-icon${issue.status === "resolved" ? " is-done" : ""}`} aria-hidden="true">{issue.status === "resolved" ? "✓" : "!"}</span><div className="hotel-request-copy"><strong>{issue.title}</strong><span className={issue.status === "resolved" ? "is-done" : ""}>{issue.room ? `Room ${issue.room} · ` : ""}{issue.status === "resolved" ? "Resolved" : issue.status === "in_progress" ? "In progress" : "Open"}</span></div><form action={updateMaintenance}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="issue_id" value={issue.id} /><label className="hotel-request-status-label">Status<select name="status" defaultValue={issue.status} aria-label={`Status for ${issue.title}`}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label><button className="hotel-request-action" type="submit">Update</button></form></div>) : <div className="hotel-request-empty"><strong>No maintenance issues yet</strong><p>Add an issue above to get started.</p></div>}
        </>}
      </section>
    </section>
  </main>;
}


