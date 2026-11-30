"use client";
import { useEffect, useState } from "react";
import { assignTask, clearTaskAssignment } from "./task-actions";
import { localMinute, dueTimeFromLocal } from "./task-time";
type Person={user_id:string;email:string;role:string;display_name:string|null};
export function LocalDueTime({value}:{value:string}) {
  const [label,setLabel]=useState<string | null>(null);
  useEffect(()=>{const date=new Date(value); if (!Number.isNaN(date.getTime())) setLabel(date.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}));},[value]);
  return <span>Due: <time dateTime={value}>{label ? `${label} (your local time)` : `${value} (UTC)`}</time></span>;
}
export function TaskAssignmentForm({id,type,taskKey,title,people,assignedTo,dueAt}:{id:string;type:string;taskKey:string;title:string;people:Person[];assignedTo?:string;dueAt?:string|null}) {
  const [local,setLocal]=useState("");
  const [ready,setReady]=useState(false);
  useEffect(()=>{const date=dueAt ? new Date(dueAt) : null; setLocal(date && !Number.isNaN(date.getTime()) ? localMinute(date) : ""); setReady(true);},[dueAt]);
  const {valid,utc}=dueTimeFromLocal(local);
  return <form action={assignTask} className="task-assignment-form"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="task_type" value={type} /><input type="hidden" name="task_key" value={taskKey} /><input type="hidden" name="due_at_utc" value={utc} />
    <label>Assign to<select name="assignee" defaultValue={assignedTo ?? ""} required aria-label={`Assign ${title}`}><option value="" disabled>Choose teammate</option>{people.map(p=><option key={p.user_id} value={p.user_id} disabled={p.role==="maintenance" && type!=="maintenance"}>{p.display_name ? `${p.display_name} · ${p.email}` : p.email}</option>)}</select></label>
    <label>Due date &amp; time (optional)<input type="datetime-local" name="due_local" min="2000-01-01T00:00" max="2100-12-31T23:59" value={local} onChange={event=>setLocal(event.target.value)} aria-label={`Due date and time for ${title} in your device’s time zone`} /></label>
    <button className="hotel-request-action" type="submit" disabled={!ready || !valid}>{assignedTo ? "Update" : "Assign"}</button>
    {assignedTo && <button className="hotel-request-action" type="submit" formAction={clearTaskAssignment} formNoValidate>Unassign</button>}
    {!valid && <span className="task-time-error" role="alert">Choose a valid local time.</span>}
    <small>Time uses your device’s time zone.</small>
  </form>;
}
