-- Managers assign existing active tasks to members of the same workspace.
create table public.task_assignments (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_type text not null check (task_type in ('request','housekeeping','maintenance')),
  task_key text not null check (char_length(task_key) between 1 and 40),
  assigned_to uuid not null,
  assigned_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, task_type, task_key),
  foreign key (workspace_id, assigned_to) references public.workspace_members(workspace_id,user_id) on delete cascade
);
alter table public.task_assignments enable row level security;
revoke all on public.task_assignments from public, anon, authenticated;
grant select on public.task_assignments to authenticated;
create policy "Managers and assignees can view assignments" on public.task_assignments for select to authenticated
  using (public.is_workspace_member(workspace_id) and
    (assigned_to=auth.uid() or public.has_workspace_role(workspace_id,array['owner','admin']::text[])));

create function public.set_task_assignment(target_workspace uuid, task_kind text, task_id text, target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare member_role text; active_task boolean := false;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace,array['owner','admin']::text[]) then
    raise exception 'Only managers can assign tasks' using errcode='42501';
  end if;
  if task_kind not in ('request','housekeeping','maintenance') or task_kind is null
    or task_id is null or char_length(task_id) not between 1 and 40 then
    raise exception 'Invalid task' using errcode='22023';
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
  select role into member_role from public.workspace_members
    where workspace_id=target_workspace and user_id=target_user for key share;
  if member_role is null or (member_role='maintenance' and task_kind<>'maintenance') then
    raise exception 'This teammate cannot access this task' using errcode='42501';
  end if;
  insert into public.task_assignments(workspace_id,task_type,task_key,assigned_to,assigned_by,updated_at)
    values(target_workspace,task_kind,task_id,target_user,auth.uid(),now())
    on conflict (workspace_id,task_type,task_key) do update
      set assigned_to=excluded.assigned_to, assigned_by=excluded.assigned_by, updated_at=excluded.updated_at;
end;
$$;
revoke all on function public.set_task_assignment(uuid,text,text,uuid) from public, anon;
grant execute on function public.set_task_assignment(uuid,text,text,uuid) to authenticated;

-- Completing or deleting the underlying item clears its assignment.
create function public.clear_finished_task_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare kind text; item_key text; finished boolean;
begin
  if tg_table_name='hotel_requests' then
    kind:='request'; item_key:=old.id::text;
    if tg_op='DELETE' then finished:=true; else finished:=new.status='completed'; end if;
  elsif tg_table_name='housekeeping_rooms' then
    kind:='housekeeping'; item_key:=old.room;
    if tg_op='DELETE' then finished:=true; else finished:=new.status='clean'; end if;
  else
    kind:='maintenance'; item_key:=old.id::text;
    if tg_op='DELETE' then finished:=true; else finished:=new.status='resolved'; end if;
  end if;
  if finished then delete from public.task_assignments where workspace_id=old.workspace_id and task_type=kind and task_key=item_key; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function public.clear_finished_task_assignment() from public, anon, authenticated;
create trigger clear_finished_request_assignment after update of status or delete on public.hotel_requests for each row execute function public.clear_finished_task_assignment();
create trigger clear_finished_housekeeping_assignment after update of status or delete on public.housekeeping_rooms for each row execute function public.clear_finished_task_assignment();
create trigger clear_finished_maintenance_assignment after update of status or delete on public.hotel_maintenance for each row execute function public.clear_finished_task_assignment();
