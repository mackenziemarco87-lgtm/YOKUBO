-- Draft only. Requires the reviewed production invitation schema and RLS policies.
create or replace function public.live_owner_plan(p_owner uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case s.stripe_price_id when 'price_1UptMPI663ycMe12miTU3gXa' then 'pro' when 'price_1UptQ3I663ycMe12FqRYCt1v' then 'premium' when 'price_1UptQnI663ycMe12fNaD3MtS' then 'hotel' end
  from public.billing_subscriptions s where s.user_id=p_owner
    and s.stripe_price_id in ('price_1UptMPI663ycMe12miTU3gXa','price_1UptQ3I663ycMe12FqRYCt1v','price_1UptQnI663ycMe12fNaD3MtS')
    and s.current_period_start<=now() and s.current_period_end>now()
    and (s.status='active' or (s.status='trialing' and s.trial_end>now()))
  order by case s.stripe_price_id when 'price_1UptQnI663ycMe12fNaD3MtS' then 3 when 'price_1UptQ3I663ycMe12FqRYCt1v' then 2 else 1 end desc limit 1
$$;
revoke all on function public.live_owner_plan(uuid) from public,anon,authenticated;

create or replace function public.live_workspace_access(p_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.workspaces w where w.id=p_workspace and public.live_owner_plan(w.created_by) is not null)
$$;
revoke all on function public.live_workspace_access(uuid) from public,anon,authenticated;

-- Show only the caller's memberships, including paused workspaces so that
-- owners and team members can understand why access is unavailable.
create or replace function public.list_my_live_workspaces()
returns table (id uuid, name text, created_at timestamptz, role text, access_allowed boolean)
language sql stable security definer set search_path = '' as $$
  select w.id,w.name,w.created_at,m.role,public.live_workspace_access(w.id)
  from public.workspace_members m join public.workspaces w on w.id=m.workspace_id
  where m.user_id=auth.uid() order by w.created_at;
$$;
revoke all on function public.list_my_live_workspaces() from public,anon;
grant execute on function public.list_my_live_workspaces() to authenticated;

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.live_workspace_access(target_workspace_id) and exists(select 1 from public.workspace_members m where m.workspace_id=target_workspace_id and m.user_id=auth.uid())
$$;
create or replace function public.has_workspace_role(target_workspace_id uuid,allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select public.live_workspace_access(target_workspace_id) and exists(select 1 from public.workspace_members m where m.workspace_id=target_workspace_id and m.user_id=auth.uid() and (m.role=any(allowed_roles) or (m.role in ('executive_housekeeper','reception') and 'admin'=any(allowed_roles))))
$$;
revoke all on function public.is_workspace_member(uuid),public.has_workspace_role(uuid,text[]) from public,anon;
grant execute on function public.is_workspace_member(uuid),public.has_workspace_role(uuid,text[]) to authenticated;

create or replace function public.live_team_count(p_owner uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (select count(distinct m.user_id) from public.workspace_members m join public.workspaces w on w.id=m.workspace_id where w.created_by=p_owner)
    + (select count(distinct i.email) from public.workspace_invitations i join public.workspaces w on w.id=i.workspace_id where w.created_by=p_owner and i.status='pending' and not exists (select 1 from public.workspace_members m join public.workspaces w2 on w2.id=m.workspace_id join auth.users u on u.id=m.user_id where w2.created_by=p_owner and lower(u.email)=i.email))
$$;
revoke all on function public.live_team_count(uuid) from public,anon,authenticated;

create or replace function public.invite_workspace_member(target_workspace uuid,target_email text,target_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare address text:=lower(btrim(target_email)); owner_id uuid; plan text; known_person boolean; team_limit integer;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace,array['owner','admin']::text[]) then raise exception 'Only owners and managers can invite teammates' using errcode='42501'; end if;
  if address is null or char_length(address) not between 3 and 254 or position('@' in address)<=1 or target_role is null or target_role not in ('admin','member','maintenance','executive_housekeeper','reception') then raise exception 'Invalid invitation' using errcode='22023'; end if;
  select created_by into owner_id from public.workspaces where id=target_workspace;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,418294));
  plan:=public.live_owner_plan(owner_id);
  team_limit:=case plan when 'pro' then 2 when 'premium' then 4 when 'hotel' then 32 end;
  if team_limit is null then raise exception 'An active subscription is required' using errcode='42501'; end if;
  if exists(select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=address) then raise exception 'Already a member' using errcode='23505'; end if;
  select exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id join auth.users u on u.id=m.user_id where w.created_by=owner_id and lower(u.email)=address) or exists(select 1 from public.workspace_invitations i join public.workspaces w on w.id=i.workspace_id where w.created_by=owner_id and i.status='pending' and i.email=address) into known_person;
  if not known_person and public.live_team_count(owner_id)>=team_limit then raise exception 'Your plan team limit has been reached' using errcode='P0001'; end if;
  insert into public.workspace_invitations(workspace_id,email,role,invited_by) values(target_workspace,address,target_role,auth.uid());
end $$;
revoke all on function public.invite_workspace_member(uuid,text,text) from public,anon;
grant execute on function public.invite_workspace_member(uuid,text,text) to authenticated;

create or replace function public.accept_workspace_invitation(invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite public.workspace_invitations%rowtype; owner_id uuid; plan text; team_limit integer; known_person boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to accept' using errcode='42501'; end if;
  select i.* into invite from public.workspace_invitations i join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email where i.id=invitation_id and i.status='pending' for update of i;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  select created_by into owner_id from public.workspaces where id=invite.workspace_id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,418294));
  plan:=public.live_owner_plan(owner_id);
  team_limit:=case plan when 'pro' then 2 when 'premium' then 4 when 'hotel' then 32 end;
  if team_limit is null then raise exception 'An active subscription is required' using errcode='42501'; end if;
  select exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id where w.created_by=owner_id and m.user_id=auth.uid()) into known_person;
  if not known_person and public.live_team_count(owner_id)>team_limit then raise exception 'Your plan team limit has been reached' using errcode='P0001'; end if;
  insert into public.workspace_members(workspace_id,user_id,role) values(invite.workspace_id,auth.uid(),invite.role) on conflict(workspace_id,user_id) do nothing;
  update public.workspace_invitations set status='accepted' where id=invite.id;
  return invite.workspace_id;
end $$;
revoke all on function public.accept_workspace_invitation(uuid) from public,anon;
grant execute on function public.accept_workspace_invitation(uuid) to authenticated;

create or replace function public.create_workspace(workspace_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare owner_id uuid:=auth.uid(); plan text; workspace_limit integer; new_id uuid;
begin
  if owner_id is null then raise exception 'Sign in to create a workspace' using errcode='42501'; end if;
  if workspace_name is null or char_length(btrim(workspace_name)) not between 1 and 120 then raise exception 'Invalid workspace name' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,418294));
  plan:=public.live_owner_plan(owner_id);
  workspace_limit:=case plan when 'pro' then 7 when 'premium' then 15 when 'hotel' then 3 end;
  if workspace_limit is null then raise exception 'An active subscription is required' using errcode='42501'; end if;
  if (select count(*) from public.workspaces where created_by=owner_id)>=workspace_limit then raise exception 'Your workspace limit has been reached' using errcode='P0001'; end if;
  insert into public.workspaces(name,created_by) values(btrim(workspace_name),owner_id) returning id into new_id;
  insert into public.workspace_members(workspace_id,user_id,role) values(new_id,owner_id,'owner');
  return new_id;
end $$;
revoke all on function public.create_workspace(text) from public,anon;
grant execute on function public.create_workspace(text) to authenticated;
