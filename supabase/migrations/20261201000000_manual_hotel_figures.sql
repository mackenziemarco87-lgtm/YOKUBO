-- Isolated test project: dated, manually entered hotel figures.
create table public.hotel_daily_figures (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  figure_date date not null check (figure_date between date '2000-01-01' and date '2100-12-31'),
  occupied_rooms integer not null check (occupied_rooms >= 0),
  total_rooms integer not null check (total_rooms between 1 and 100000),
  arrivals integer not null check (arrivals between 0 and 100000),
  departures integer check (departures between 0 and 100000),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, figure_date),
  check (occupied_rooms <= total_rooms)
);
alter table public.hotel_daily_figures enable row level security;
revoke all on public.hotel_daily_figures from public, anon, authenticated;
grant select on public.hotel_daily_figures to authenticated;
create policy "Members can read their hotel figures" on public.hotel_daily_figures
  for select to authenticated using (public.is_workspace_member(workspace_id));

create or replace function public.save_hotel_daily_figures(
  target_workspace_id uuid, target_date date, occupied integer, arrival_count integer, departure_count integer
) returns void language plpgsql security definer set search_path = '' as $$
declare
  rooms integer;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if target_date is null or target_date < date '2000-01-01' or target_date > date '2100-12-31'
    or occupied is null or occupied < 0 or occupied > 100000
    or arrival_count is null or arrival_count < 0 or arrival_count > 100000
    or (departure_count is not null and (departure_count < 0 or departure_count > 100000)) then
    raise exception 'Invalid daily figures.' using errcode = '22023';
  end if;
  select room_count into rooms from public.hotel_profiles where workspace_id = target_workspace_id for update;
  if rooms is null or rooms < 1 then
    raise exception 'Add a total room count greater than zero in hotel details first.' using errcode = 'P0001';
  end if;
  if occupied > rooms then
    raise exception 'Occupied rooms cannot exceed total rooms.' using errcode = '22023';
  end if;
  insert into public.hotel_daily_figures (workspace_id, figure_date, occupied_rooms, total_rooms, arrivals, departures, updated_at)
    values (target_workspace_id, target_date, occupied, rooms, arrival_count, departure_count, now())
    on conflict (workspace_id, figure_date) do update set
      occupied_rooms = excluded.occupied_rooms, total_rooms = excluded.total_rooms,
      arrivals = excluded.arrivals, departures = excluded.departures, updated_at = excluded.updated_at;
end;
$$;
revoke all on function public.save_hotel_daily_figures(uuid,date,integer,integer,integer) from public, anon;
grant execute on function public.save_hotel_daily_figures(uuid,date,integer,integer,integer) to authenticated;

