import { createClient } from "@/lib/supabase/server";
import { markTaskNotificationRead } from "./task-actions";
type Notice={id:string;task_type:string;created_at:string;read_at:string|null};
export async function TaskNotifications({id,userId,status}:{id:string;userId:string;status?:string}) {
  const supabase=await createClient();
  const [list,count]=await Promise.all([
    supabase.from("task_notifications").select("id,task_type,created_at,read_at").eq("workspace_id",id).eq("recipient_id",userId).order("created_at",{ascending:false}).limit(50),
    supabase.from("task_notifications").select("id",{count:"exact",head:true}).eq("workspace_id",id).eq("recipient_id",userId).is("read_at",null),
  ]);
  const notices:Notice[]=list.data ?? [];
  return <section id="task-notifications" className="hotel-detail-section task-notifications" aria-labelledby="task-notifications-title">
    <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true">♢</span><div><p className="hotel-section-overline">YOUR UPDATES</p><h2 id="task-notifications-title">Notifications</h2><p>Task assignments and deadline changes for you.</p></div>{!count.error && <span className="hotel-section-badge">{count.count ?? 0} UNREAD</span>}</div>
    {status==="read" && <p className="workspace-notice" role="status">Notification marked as read.</p>}
    {status==="error" && <p className="workspace-error" role="alert">Couldn’t update the notification. Please try again.</p>}
    {list.error || count.error ? <p className="hotel-section-message">Notifications could not be loaded.</p> : notices.length ? <ul className="notice-list">{notices.map(notice=><li key={notice.id}><div><strong>{notice.read_at ? "Task update" : "New task update"}</strong><span>{notice.task_type==="housekeeping" ? "Housekeeping" : notice.task_type==="maintenance" ? "Maintenance" : "Guest request"} · A task was assigned to you or its due time changed.</span><time dateTime={notice.created_at}>{new Date(notice.created_at).toLocaleString("en-GB",{timeZone:"UTC",year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})} UTC</time></div>{!notice.read_at && <form action={markTaskNotificationRead}><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="notification_id" value={notice.id} /><button className="hotel-request-action" type="submit">Mark read</button></form>}</li>)}</ul> : <p className="housekeeping-hint">No task notifications yet.</p>}
    <p className="housekeeping-hint"><a href="#tasks">Open My assigned tasks</a> for current work. Refresh to see new updates; email, push notifications and automatic deadline reminders are not connected.</p>
  </section>;
}
