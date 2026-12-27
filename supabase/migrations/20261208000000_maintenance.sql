-- Maintenance issues are private to members of the hotel workspace.
create table public.hotel_maintenance (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  room text check (room is null or char_length(btrim(room)) between 1 and 40),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index hotel_maintenance_workspace_created_idx on public.hotel_maintenance(workspace_id, created_at desc);
alter table public.hotel_maintenance enable row level security;
revoke all on public.hotel_maintenance from anon, authenticated;
grant select, insert on public.hotel_maintenance to authenticated;
grant update (status) on public.hotel_maintenance to authenticated;
create policy "Members can view maintenance issues" on public.hotel_maintenance for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Members can add maintenance issues" on public.hotel_maintenance for insert to authenticated with check (public.is_workspace_member(workspace_id) and created_by = auth.uid());
create policy "Members can update maintenance status" on public.hotel_maintenance for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
