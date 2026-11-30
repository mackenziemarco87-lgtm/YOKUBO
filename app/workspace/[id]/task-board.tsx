import Link from "next/link";

type Request = {id:string;title:string;room:string|null;status:string};
type Issue = {id:string;title:string;room:string|null;status:string};
type Room = {room:string;status:string};

export function TaskBoard({ id, requests, rooms, issues, requestError, roomError, issueError, maintenanceOnly=false }: {
  id:string; requests:Request[]; rooms:Room[]; issues:Issue[];
  requestError:boolean; roomError:boolean; issueError:boolean; maintenanceOnly?:boolean;
}) {
  const activeRequests=requests.filter(item=>item.status!=="completed");
  const activeRooms=rooms.filter(room=>room.status!=="clean");
  const activeIssues=issues.filter(issue=>issue.status!=="resolved");
  const base=`/workspace/${id}`;
  const issueLink=maintenanceOnly ? `${base}/maintenance#maintenance` : `${base}#maintenance`;
  return <section id="tasks" className="hotel-detail-section tasks-board" aria-labelledby="tasks-title">
    <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true">✓</span><div><p className="hotel-section-overline">YOUR TEAM’S WORK</p><h2 id="tasks-title">Tasks</h2><p>Active work already recorded in your hotel workspace.</p></div></div>
    {!maintenanceOnly && <><div className="hotel-request-list-heading"><h3>Guest requests</h3><span>{requestError ? "Unavailable" : `${activeRequests.length} active`}</span></div>
      {requestError ? <p className="hotel-section-message">Requests could not be loaded.</p> : activeRequests.length ? <ul className="tasks-list">{activeRequests.map(item=><li key={item.id}><div><strong>{item.title}</strong><span>{item.room ? `Room ${item.room} · ` : ""}{item.status==="in_progress"?"In progress":"Open"}</span></div><Link href={`${base}#hotel-requests`}>View request →</Link></li>)}</ul> : <p className="housekeeping-hint">No active guest requests.</p>}
      <div className="hotel-request-list-heading"><h3>Housekeeping</h3><span>{roomError ? "Unavailable" : `${activeRooms.length} rooms`}</span></div>
      {roomError ? <p className="hotel-section-message">Housekeeping could not be loaded.</p> : activeRooms.length ? <ul className="tasks-list">{activeRooms.map(room=><li key={room.room}><div><strong>Room {room.room}</strong><span>{room.status==="in_progress"?"Cleaning in progress":"Needs cleaning"}</span></div><Link href={`${base}#housekeeping`}>View room →</Link></li>)}</ul> : <p className="housekeeping-hint">No tracked rooms need cleaning.</p>}</>}
    <div className="hotel-request-list-heading"><h3>Maintenance</h3><span>{issueError ? "Unavailable" : `${activeIssues.length} active`}</span></div>
    {issueError ? <p className="hotel-section-message">Maintenance issues could not be loaded.</p> : activeIssues.length ? <ul className="tasks-list">{activeIssues.map(issue=><li key={issue.id}><div><strong>{issue.title}</strong><span>{issue.room ? `Room ${issue.room} · ` : ""}{issue.status==="in_progress"?"In progress":"Open"}</span></div><Link href={issueLink}>View issue →</Link></li>)}</ul> : <p className="housekeeping-hint">No active maintenance issues.</p>}
    <p className="housekeeping-hint">Update an item in its original section; this board reflects the latest saved status. Staff assignments and due times are not available yet.</p>
  </section>;
}
