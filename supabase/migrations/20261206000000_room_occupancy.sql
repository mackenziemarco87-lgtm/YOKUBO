-- A manually maintained room status. Null means it has not been recorded.
alter table public.housekeeping_rooms add column occupancy_status text
  check (occupancy_status is null or occupancy_status in ('vacant', 'occupied'));
grant update (occupancy_status) on public.housekeeping_rooms to authenticated;
