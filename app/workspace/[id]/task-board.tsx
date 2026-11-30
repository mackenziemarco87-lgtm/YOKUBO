import Link from "next/link";
import { assignTask, clearTaskAssignment } from "./task-actions";
type Request = {id:string;title:string;room:string|null;status:string};
type Issue = {id:string;title:string;room:string|null;status:string};
type Room = {room:string;status:string};
type Assignment = {task_type:string;task_key:string;assigned_to:string};
type Person = {user_id:string;email:string;role:string;display_name:string|null};
type Task = {type:"request"|"housekeeping"|"maintenance";key:string;title:string;detail:string;href:string};

export function TaskBoard({ id, userId, manager, requests, rooms, issues, assignments, people, requestError, roomError, issueError, assignmentError, peopleError, status, maintenanceOnly=false }: {
  id:string; userId:string; manager:boolean; requests:Request[]; rooms:Room[]; issues:Issue[];
  assignments:Assignment[]; people:Person[]; requestError:boolean; roomError:boolean; issueError:boolean;
  assignmentError:boolean; peopleError:boolean; status?:string; maintenanceOnly?:boolean;
}) {
  const base=`/workspace/${id}`;
  const issueLink=maintenanceOnly ? `${base}/maintenance#maintenance` : `${base}#maintenance`;
  const tasks:Task[]=[
    ...(!maintenanceOnly ? requests.filter(item=>item.status!=="completed").map(item=>({type:"request" as const,key:item.id,title:item.title,detail:`${item.room ? `Room ${item.room} · ` : ""}${item.status==="in_progress"?"In progress":"Open"}`,href:`${base}#hotel-requests`})) : []),
    ...(!maintenanceOnly ? rooms.filter(room=>room.status!=="clean").map(room=>({type:"housekeeping" as const,key:room.room,title:`Room ${room.room}`,detail:room.status==="in_progress"?"Cleaning in progress":"Needs cleaning",href:`${base}#housekeeping`})) : []),
    ...issues.filter(issue=>issue.status!=="resolved").map(issue=>({type:"maintenance" as const,key:issue.id,title:issue.title,detail:`${issue.room ? `Room ${issue.room} · ` : ""}${issue.status==="in_progress"?"In progress":"Open"}`,href:issueLink})),
  ];
  const assignmentFor=(task:Task)=>assignments.find(a=>a.task_type===task.type && a.task_key===task.key);
  const myTasks=tasks.filter(task=>assignmentFor(task)?.assigned_to===userId);
  const labels={request:"Guest requests",housekeeping:"Housekeeping",maintenance:"Maintenance"} as const;
  const errors={request:requestError,housekeeping:roomError,maintenance:issueError};
  const kinds:Task["type"][]=maintenanceOnly ? ["maintenance"] : ["request","housekeeping","maintenance"];
  return <section id="tasks" className="hotel-detail-section tasks-board" aria-labelledby="tasks-title">
    <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true">✓</span><div><p className="hotel-section-overline">YOUR TEAM’S WORK</p><h2 id="tasks-title">Tasks</h2><p>Active work already recorded in your hotel workspace.</p></div></div>
    {status==="saved" && <p className="workspace-notice" role="status">Task assigned.</p>}
    {status==="cleared" && <p className="workspace-notice" role="status">Task assignment removed.</p>}
    {(status==="invalid" || status==="error") && <p className="workspace-error" role="alert">Couldn’t update the assignment. Check that the task is still active and the teammate has access to it.</p>}
    {assignmentError ? <p className="workspace-error" role="alert">Assignments could not be loaded.</p> : <>
      <div className="hotel-request-list-heading"><h3>My assigned tasks</h3><span>{myTasks.length} active</span></div>
      {myTasks.length ? <ul className="tasks-list">{myTasks.map(task=><li key={`${task.type}:${task.key}`}><div><strong>{task.title}</strong><span>{labels[task.type]} · {task.detail}</span></div><Link href={task.href}>View task →</Link></li>)}</ul> : <p className="housekeeping-hint">No active tasks assigned to you.</p>}
      {(requestError || roomError || issueError) && <p className="housekeeping-hint">Some task details could not be loaded, so this list may be incomplete.</p>}
    </>}
    {kinds.map(kind=>{
      const items=tasks.filter(task=>task.type===kind);
      return <div key={kind}><div className="hotel-request-list-heading"><h3>{labels[kind]}</h3><span>{errors[kind] ? "Unavailable" : `${items.length} active`}</span></div>
        {errors[kind] ? <p className="hotel-section-message">{labels[kind]} could not be loaded.</p> : items.length ? <ul className="tasks-list">{items.map(task=>{
          const assignment=assignmentFor(task);
          const person=assignment && people.find(p=>p.user_id===assignment.assigned_to);
          return <li key={task.key} className="task-assignment-row"><div><strong>{task.title}</strong><span>{task.detail}</span>
            {!assignmentError && (manager ? <span>{assignment ? `Assigned to ${person?.display_name || person?.email || "a teammate"}` : "Unassigned"}</span> : assignment?.assigned_to===userId ? <span>Assigned to you</span> : null)}
            <Link href={task.href}>View task →</Link></div>
            {manager && !assignmentError && !peopleError && <form action={assignTask} className="task-assignment-form"><input type="hidden" name="workspace_id" value={id} /><input type="hidden" name="task_type" value={task.type} /><input type="hidden" name="task_key" value={task.key} /><label>Assign to<select name="assignee" defaultValue={assignment?.assigned_to ?? ""} required aria-label={`Assign ${task.title}`}><option value="" disabled>Choose teammate</option>{people.map(p=><option key={p.user_id} value={p.user_id} disabled={p.role==="maintenance" && task.type!=="maintenance"}>{p.display_name ? `${p.display_name} · ${p.email}` : p.email}</option>)}</select></label><button className="hotel-request-action" type="submit">{assignment ? "Update" : "Assign"}</button>{assignment && <button className="hotel-request-action" type="submit" formAction={clearTaskAssignment} formNoValidate>Unassign</button>}</form>}
          </li>;
        })}</ul> : <p className="housekeeping-hint">No active {labels[kind].toLowerCase()}.</p>}
      </div>;
    })}
    {manager && peopleError && <p className="workspace-error" role="alert">Teammates could not be loaded, so assignments are unavailable.</p>}
    <p className="housekeeping-hint">Complete work in its original section. Assignments clear when the task is completed; there are no assignment notifications or due times yet.</p>
  </section>;
}
