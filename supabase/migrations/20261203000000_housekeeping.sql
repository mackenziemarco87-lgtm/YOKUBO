-- Manual room cleaning records, isolated by hotel workspace.
create table public.housekeeping_rooms (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  room text not null check (char_length(btrim(room)) between 1 and 40 and room = btrim(room)),
  status text not null check (status in ('needs_cleaning', 'in_progress', 'clean')),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, room)
);
alter table public.housekeeping_rooms enable row level security;
revoke all on public.housekeeping_rooms from anon, authenticated;
grant select, insert on public.housekeeping_rooms to authenticated;
grant update (status, updated_at) on public.housekeeping_rooms to authenticated;
create policy "Members can view housekeeping rooms" on public.housekeeping_rooms
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Members can add housekeeping rooms" on public.housekeeping_rooms
  for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy "Members can update housekeeping rooms" on public.housekeeping_rooms
  for update to authenticated using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));
create function public.save_housekeeping_room(target_workspace uuid, room_name text, cleaning_status text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.housekeeping_rooms (workspace_id, room, status, updated_at)
  values (target_workspace, btrim(room_name), cleaning_status, now())
  on conflict (workspace_id, room) do update set status = excluded.status, updated_at = excluded.updated_at;
$$;
revoke all on function public.save_housekeeping_room(uuid, text, text) from public, anon;
grant execute on function public.save_housekeeping_room(uuid, text, text) to authenticated;
