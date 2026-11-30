-- Manual feedback belongs to one workspace and excludes maintenance-only staff.
create table public.guest_feedback (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  feedback text not null check (char_length(btrim(feedback)) between 1 and 500),
  room text check (room is null or char_length(btrim(room)) between 1 and 40),
  status text not null default 'new' check (status in ('new','in_progress','resolved')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index guest_feedback_workspace_created_idx on public.guest_feedback(workspace_id, created_at desc);
alter table public.guest_feedback enable row level security;
revoke all on public.guest_feedback from public, anon, authenticated;
grant select, insert on public.guest_feedback to authenticated;
grant update (status) on public.guest_feedback to authenticated;
create policy "Team can view guest feedback" on public.guest_feedback for select to authenticated
  using (public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]));
create policy "Team can add guest feedback" on public.guest_feedback for insert to authenticated
  with check (public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]) and created_by = auth.uid());
create policy "Team can update guest feedback" on public.guest_feedback for update to authenticated
  using (public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]))
  with check (public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]));
