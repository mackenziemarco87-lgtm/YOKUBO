-- Individual, manually recorded front desk movements.
create table public.front_desk_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  room text not null check (room = btrim(room) and char_length(room) between 1 and 40),
  movement_date date not null check (movement_date between date '2000-01-01' and date '2100-12-31'),
  movement_type text not null check (movement_type in ('arrival', 'departure')),
  status text not null default 'expected' check (status in ('expected', 'completed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index front_desk_workspace_date_idx on public.front_desk_movements (workspace_id, movement_date, created_at);
alter table public.front_desk_movements enable row level security;
revoke all on public.front_desk_movements from anon, authenticated;
grant select, insert on public.front_desk_movements to authenticated;
grant update (status) on public.front_desk_movements to authenticated;
create policy "Members can view front desk movements" on public.front_desk_movements for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Members can add front desk movements" on public.front_desk_movements for insert to authenticated with check (public.is_workspace_member(workspace_id) and created_by = auth.uid());
create policy "Members can update front desk movements" on public.front_desk_movements for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
