-- Complete a departure and flag its room for cleaning in one transaction.
create function public.update_front_desk_status(target_workspace uuid, target_movement uuid, new_status text)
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
  update public.front_desk_movements set status = new_status
    where workspace_id = target_workspace and id = target_movement;
  if movement.movement_type = 'departure' and movement.status = 'expected' and new_status = 'completed' then
    insert into public.housekeeping_rooms (workspace_id, room, status, updated_at)
      values (target_workspace, movement.room, 'needs_cleaning', now())
      on conflict (workspace_id, room) do update
        set status = excluded.status, updated_at = excluded.updated_at;
  end if;
end;
$$;
revoke all on function public.update_front_desk_status(uuid, uuid, text) from public, anon;
grant execute on function public.update_front_desk_status(uuid, uuid, text) to authenticated;
