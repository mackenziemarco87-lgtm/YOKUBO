-- Draft: requires live workspace authorization and policies.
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


create or replace function public.save_housekeeping_room(target_workspace uuid, room_name text, cleaning_status text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.housekeeping_rooms (workspace_id, room, status, updated_at)
  values (target_workspace, btrim(room_name), cleaning_status, now())
  on conflict (workspace_id, room) do update set status = excluded.status, updated_at = excluded.updated_at;
$$;
revoke all on function public.save_housekeeping_room(uuid, text, text) from public, anon;
grant execute on function public.save_housekeeping_room(uuid, text, text) to authenticated;

create or replace function public.update_front_desk_status(target_workspace uuid, target_movement uuid, new_status text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  movement public.front_desk_movements%rowtype;
begin
  if new_status not in ('expected', 'completed') or new_status is null then
    raise exception 'Invalid front desk status' using errcode = '22023';
  end if;
  select * into movement from public.front_desk_movements
    where workspace_id = target_workspace and id = target_movement for update;
  if not found then
    raise exception 'Front desk record not found' using errcode = 'P0002';
  end if;
  if movement.status = 'expected' and new_status = 'completed' then
    if movement.movement_type = 'departure' then
      insert into public.housekeeping_rooms (workspace_id, room, status, occupancy_status, updated_at)
        values (target_workspace, movement.room, 'needs_cleaning', 'vacant', now())
        on conflict (workspace_id, room) do update
          set status = excluded.status, occupancy_status = excluded.occupancy_status, updated_at = excluded.updated_at;
    else
      update public.housekeeping_rooms set occupancy_status = 'occupied'
        where workspace_id = target_workspace and room = movement.room;
      if not found then
        raise exception 'Add this room in housekeeping before completing check-in' using errcode = 'P0001';
      end if;
    end if;
  end if;
  update public.front_desk_movements set status = new_status
    where workspace_id = target_workspace and id = target_movement;
end;
$$;
revoke all on function public.update_front_desk_status(uuid, uuid, text) from public, anon;
grant execute on function public.update_front_desk_status(uuid, uuid, text) to authenticated;
