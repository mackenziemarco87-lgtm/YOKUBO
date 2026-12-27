-- Draft only. Apply atomically with the reviewed live membership helpers.
alter table public.workspace_members add column if not exists display_name text;

create or replace function public.list_workspace_invitations(target_workspace uuid)
returns table(id uuid,email text,role text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select i.id,i.email,i.role,i.created_at from public.workspace_invitations i
  where i.workspace_id=target_workspace and i.status='pending'
    and public.has_workspace_role(target_workspace,array['owner','admin']::text[])
  order by i.created_at desc
$$;

create or replace function public.list_my_workspace_invitations()
returns table(id uuid,workspace_name text,role text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select i.id,w.name,i.role,i.created_at from public.workspace_invitations i
  join public.workspaces w on w.id=i.workspace_id
  join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email
  where i.status='pending' and public.live_workspace_access(i.workspace_id) order by i.created_at desc
$$;

create or replace function public.list_workspace_team_details(target_workspace uuid)
returns table(user_id uuid,email text,role text,joined_at timestamptz,display_name text)
language sql stable security definer set search_path='' as $$
  select m.user_id,u.email::text,m.role,m.created_at,m.display_name
  from public.workspace_members m join auth.users u on u.id=m.user_id
  where m.workspace_id=target_workspace and public.has_workspace_role(target_workspace,array['owner','admin']::text[])
  order by m.created_at
$$;

create or replace function public.revoke_workspace_invitation(invitation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.workspace_invitations i set status='revoked' where i.id=invitation_id and i.status='pending'
    and public.has_workspace_role(i.workspace_id,array['owner','admin']::text[]);
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
end $$;

create or replace function public.remove_workspace_member(target_workspace uuid,target_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare caller_role text; member_role text;
begin
  if not public.live_workspace_access(target_workspace) then raise exception 'Workspace access paused' using errcode='42501'; end if;
  select role into caller_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
  select role into member_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user for update;
  if auth.uid() is null or caller_role is null or target_user=auth.uid() or member_role is null or member_role='owner'
    or not (caller_role='owner' or (caller_role in ('admin','executive_housekeeper','reception') and member_role in ('member','maintenance'))) then
    raise exception 'Cannot remove this team member' using errcode='42501';
  end if;
  delete from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
end $$;

revoke all on function public.list_workspace_invitations(uuid),public.list_my_workspace_invitations(),public.list_workspace_team_details(uuid),public.revoke_workspace_invitation(uuid),public.remove_workspace_member(uuid,uuid) from public,anon;
grant execute on function public.list_workspace_invitations(uuid),public.list_my_workspace_invitations(),public.list_workspace_team_details(uuid),public.revoke_workspace_invitation(uuid),public.remove_workspace_member(uuid,uuid) to authenticated;
