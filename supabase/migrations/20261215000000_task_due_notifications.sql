-- Deadlines use UTC instants; in-app notifications are private to the recipient.
alter table public.task_assignments add column due_at timestamptz
  check (due_at is null or (due_at >= timestamptz '2000-01-01 00:00:00+00' and due_at < timestamptz '2101-01-01 00:00:00+00'));
create table public.task_notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  recipient_id uuid not null,
  task_type text not null check (task_type in ('request','housekeeping','maintenance')),
  task_key text not null check (char_length(task_key) between 1 and 40),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  foreign key (workspace_id,recipient_id) references public.workspace_members(workspace_id,user_id) on delete cascade
);
create index task_notifications_recipient_idx on public.task_notifications(workspace_id,recipient_id,created_at desc);
alter table public.task_notifications enable row level security;
revoke all on public.task_notifications from public, anon, authenticated;
grant select on public.task_notifications to authenticated;
grant update (read_at) on public.task_notifications to authenticated;
create policy "Recipients can read task notifications" on public.task_notifications for select to authenticated
  using (recipient_id=auth.uid() and public.is_workspace_member(workspace_id));
create policy "Recipients can mark notifications read" on public.task_notifications for update to authenticated
  using (recipient_id=auth.uid() and public.is_workspace_member(workspace_id))
  with check (recipient_id=auth.uid() and public.is_workspace_member(workspace_id));

create function public.set_task_assignment_with_due(target_workspace uuid, task_kind text, task_id text, target_user uuid, target_due_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare member_role text; active_task boolean := false; previous_user uuid; previous_due timestamptz; had_assignment boolean;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace,array['owner','admin']::text[]) then
    raise exception 'Only managers can assign tasks' using errcode='42501';
  end if;
  if task_kind not in ('request','housekeeping','maintenance') or task_kind is null
    or task_id is null or char_length(task_id) not between 1 and 40
    or (target_due_at is not null and (target_due_at < timestamptz '2000-01-01 00:00:00+00' or target_due_at >= timestamptz '2101-01-01 00:00:00+00')) then
    raise exception 'Invalid task or due time' using errcode='22023';
  end if;
  if task_kind='request' then
    select true into active_task from public.hotel_requests where workspace_id=target_workspace and id::text=task_id and status<>'completed' for update;
  elsif task_kind='housekeeping' then
    select true into active_task from public.housekeeping_rooms where workspace_id=target_workspace and room=task_id and status<>'clean' for update;
  else
    select true into active_task from public.hotel_maintenance where workspace_id=target_workspace and id::text=task_id and status<>'resolved' for update;
  end if;
  if not coalesce(active_task,false) then raise exception 'Active task not found' using errcode='P0002'; end if;
  if target_user is null then
    delete from public.task_assignments where workspace_id=target_workspace and task_type=task_kind and task_key=task_id;
    return;
  end if;
  select role into member_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user for key share;
  if member_role is null or (member_role='maintenance' and task_kind<>'maintenance') then
    raise exception 'This teammate cannot access this task' using errcode='42501';
  end if;
  select assigned_to,due_at into previous_user,previous_due from public.task_assignments
    where workspace_id=target_workspace and task_type=task_kind and task_key=task_id for update;
  had_assignment := found;
  insert into public.task_assignments(workspace_id,task_type,task_key,assigned_to,assigned_by,updated_at,due_at)
    values(target_workspace,task_kind,task_id,target_user,auth.uid(),now(),target_due_at)
    on conflict (workspace_id,task_type,task_key) do update
      set assigned_to=excluded.assigned_to, assigned_by=excluded.assigned_by, updated_at=excluded.updated_at, due_at=excluded.due_at;
  if not had_assignment or previous_user is distinct from target_user or previous_due is distinct from target_due_at then
    insert into public.task_notifications(workspace_id,recipient_id,task_type,task_key)
      values(target_workspace,target_user,task_kind,task_id);
  end if;
end;
$$;
revoke all on function public.set_task_assignment_with_due(uuid,text,text,uuid,timestamptz) from public, anon;
grant execute on function public.set_task_assignment_with_due(uuid,text,text,uuid,timestamptz) to authenticated;

-- Keep the existing action working while the updated preview is deployed.
create or replace function public.set_task_assignment(target_workspace uuid, task_kind text, task_id text, target_user uuid)
returns void language sql security invoker set search_path = '' as $$
  select public.set_task_assignment_with_due(target_workspace,task_kind,task_id,target_user,null);
$$;
