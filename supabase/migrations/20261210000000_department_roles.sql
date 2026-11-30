-- Department role names and permissions for the isolated test workspace.
alter table public.workspace_members drop constraint workspace_members_role_check;
alter table public.workspace_members add constraint workspace_members_role_check
  check (role in ('owner', 'admin', 'member', 'maintenance', 'executive_housekeeper', 'reception'));
alter table public.workspace_invitations drop constraint workspace_invitations_role_check;
alter table public.workspace_invitations add constraint workspace_invitations_role_check
  check (role in ('admin', 'member', 'maintenance', 'executive_housekeeper', 'reception'));

-- Executive housekeepers and reception have the same capabilities as admins.
create or replace function public.has_workspace_role(target_workspace_id uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace_id and m.user_id = auth.uid()
      and (m.role = any(allowed_roles)
        or (m.role in ('executive_housekeeper','reception') and 'admin' = any(allowed_roles)))
  );
$$;

-- A maintenance-only member cannot read or change other departments' data.
create policy "Department access" on public.hotel_profiles as restrictive for all to authenticated
  using (not public.has_workspace_role(workspace_id,array['maintenance']::text[]))
  with check (not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy "Department access" on public.hotel_agents as restrictive for all to authenticated
  using (not public.has_workspace_role(workspace_id,array['maintenance']::text[]))
  with check (not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy "Department access" on public.hotel_daily_figures as restrictive for all to authenticated
  using (not public.has_workspace_role(workspace_id,array['maintenance']::text[]))
  with check (not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy "Department access" on public.hotel_requests as restrictive for all to authenticated
  using (not public.has_workspace_role(workspace_id,array['maintenance']::text[]))
  with check (not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy "Department access" on public.housekeeping_rooms as restrictive for all to authenticated
  using (not public.has_workspace_role(workspace_id,array['maintenance']::text[]))
  with check (not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy "Department access" on public.front_desk_movements as restrictive for all to authenticated
  using (not public.has_workspace_role(workspace_id,array['maintenance']::text[]))
  with check (not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy "Department member privacy" on public.workspace_members as restrictive for select to authenticated
  using (user_id = auth.uid() or not public.has_workspace_role(workspace_id,array['maintenance']::text[]));

create or replace function public.invite_workspace_member(target_workspace uuid, target_email text, target_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare normalized_email text := lower(btrim(target_email));
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Only owners and managers can invite teammates' using errcode = '42501';
  end if;
  if normalized_email is null or char_length(normalized_email) not between 3 and 254
    or position('@' in normalized_email) <= 1
    or target_role not in ('admin','member','maintenance','executive_housekeeper','reception') or target_role is null then
    raise exception 'Invalid invitation' using errcode = '22023';
  end if;
  if exists (select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=normalized_email) then
    raise exception 'This person is already a member' using errcode = '23505';
  end if;
  insert into public.workspace_invitations (workspace_id,email,role,invited_by)
    values (target_workspace,normalized_email,target_role,auth.uid());
end;
$$;

create or replace function public.remove_workspace_member(target_workspace uuid, target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare caller_role text; member_role text;
begin
  select role into caller_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
  select role into member_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user for update;
  if auth.uid() is null or caller_role is null or target_user=auth.uid() or member_role is null or member_role='owner'
    or not (caller_role='owner' or (caller_role in ('admin','executive_housekeeper','reception') and member_role in ('member','maintenance'))) then
    raise exception 'Cannot remove this team member' using errcode='42501';
  end if;
  delete from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
end;
$$;
