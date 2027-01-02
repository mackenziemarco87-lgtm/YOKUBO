-- Apply after the plan-aware application is deployed and verified.
begin;

-- Add a restrictive Hotel-plan check to hotel-only tables. Existing access
-- policies still apply and no data is deleted when a plan changes.
do $$
declare table_name text;
begin
  foreach table_name in array array['hotel_profiles','hotel_requests','hotel_daily_figures',
    'housekeeping_rooms','front_desk_movements','hotel_maintenance','guest_feedback',
    'hotel_review_settings']
  loop
    if not exists (
      select 1 from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = c.oid
      where n.nspname = 'public' and c.relname = table_name and c.relrowsecurity
        and a.attname = 'workspace_id' and not a.attisdropped
    ) then
      raise exception 'Hotel table missing, incompatible, or RLS disabled: %', table_name;
    end if;
    execute format('drop policy if exists live_hotel_plan_required on public.%I', table_name);
    execute format('create policy live_hotel_plan_required on public.%I as restrictive for all to authenticated using (public.is_live_hotel_workspace(workspace_id)) with check (public.is_live_hotel_workspace(workspace_id))', table_name);
  end loop;
end
$$;

-- This existing security-definer function bypasses table RLS, so it must also
-- enforce the Hotel plan explicitly.
create or replace function public.save_hotel_daily_figures(target_workspace_id uuid, target_date date,
  occupied integer, arrival_count integer, departure_count integer)
returns void language plpgsql security definer set search_path = '' as $$
declare rooms integer;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[])
     or not public.is_live_hotel_workspace(target_workspace_id) then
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


commit;


