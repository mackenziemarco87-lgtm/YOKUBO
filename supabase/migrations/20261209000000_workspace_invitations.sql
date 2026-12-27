-- Invitations are accepted only by a signed-in, verified matching email.
create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254 and position('@' in email) > 1),
  role text not null check (role in ('admin', 'member')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index workspace_invitations_pending_unique on public.workspace_invitations(workspace_id,email) where status='pending';
alter table public.workspace_invitations enable row level security;
revoke all on public.workspace_invitations from public, anon, authenticated;

create function public.invite_workspace_member(target_workspace uuid, target_email text, target_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare normalized_email text := lower(btrim(target_email));
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Only owners and managers can invite teammates' using errcode = '42501';
  end if;
  if normalized_email is null or char_length(normalized_email) not between 3 and 254 or position('@' in normalized_email) <= 1 or target_role not in ('admin','member') or target_role is null then
    raise exception 'Invalid invitation' using errcode = '22023';
  end if;
  if exists (select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=normalized_email) then
    raise exception 'This person is already a member' using errcode = '23505';
  end if;
  insert into public.workspace_invitations (workspace_id,email,role,invited_by)
    values (target_workspace,normalized_email,target_role,auth.uid());
end;
$$;

create function public.list_workspace_invitations(target_workspace uuid)
returns table (id uuid, email text, role text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id,i.email,i.role,i.created_at from public.workspace_invitations i
  where i.workspace_id=target_workspace and i.status='pending'
    and public.has_workspace_role(target_workspace, array['owner','admin']::text[])
  order by i.created_at desc;
$$;

create function public.list_my_workspace_invitations()
returns table (id uuid, workspace_name text, role text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id,w.name,i.role,i.created_at from public.workspace_invitations i
  join public.workspaces w on w.id=i.workspace_id
  join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email
  where i.status='pending' order by i.created_at desc;
$$;

create function public.list_workspace_team(target_workspace uuid)
returns table (user_id uuid, email text, role text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id,u.email::text,m.role,m.created_at from public.workspace_members m
  join auth.users u on u.id=m.user_id
  where m.workspace_id=target_workspace and public.has_workspace_role(target_workspace, array['owner','admin']::text[])
  order by m.created_at;
$$;

create function public.remove_workspace_member(target_workspace uuid, target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare caller_role text; member_role text;
begin
  select role into caller_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
  select role into member_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user for update;
  if auth.uid() is null or caller_role is null or target_user=auth.uid() or member_role is null or member_role='owner'
    or not (caller_role='owner' or (caller_role='admin' and member_role='member')) then
    raise exception 'Cannot remove this team member' using errcode='42501';
  end if;
  delete from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
end;
$$;

create function public.accept_workspace_invitation(invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite public.workspace_invitations%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to accept' using errcode='42501'; end if;
  select i.* into invite from public.workspace_invitations i
    join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email
    where i.id=invitation_id and i.status='pending' for update of i;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  insert into public.workspace_members (workspace_id,user_id,role) values (invite.workspace_id,auth.uid(),invite.role)
    on conflict (workspace_id,user_id) do nothing;
  update public.workspace_invitations set status='accepted' where id=invite.id;
  return invite.workspace_id;
end;
$$;

create function public.revoke_workspace_invitation(invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.workspace_invitations i set status='revoked' where i.id=invitation_id and i.status='pending'
    and public.has_workspace_role(i.workspace_id, array['owner','admin']::text[]);
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
end;
$$;

revoke all on function public.invite_workspace_member(uuid,text,text) from public, anon;
revoke all on function public.list_workspace_invitations(uuid) from public, anon;
revoke all on function public.list_my_workspace_invitations() from public, anon;
revoke all on function public.list_workspace_team(uuid) from public, anon;
revoke all on function public.remove_workspace_member(uuid,uuid) from public, anon;
revoke all on function public.accept_workspace_invitation(uuid) from public, anon;
revoke all on function public.revoke_workspace_invitation(uuid) from public, anon;
grant execute on function public.invite_workspace_member(uuid,text,text) to authenticated;
grant execute on function public.list_workspace_invitations(uuid) to authenticated;
grant execute on function public.list_my_workspace_invitations() to authenticated;
grant execute on function public.list_workspace_team(uuid) to authenticated;
grant execute on function public.remove_workspace_member(uuid,uuid) to authenticated;
grant execute on function public.accept_workspace_invitation(uuid) to authenticated;
grant execute on function public.revoke_workspace_invitation(uuid) to authenticated;
