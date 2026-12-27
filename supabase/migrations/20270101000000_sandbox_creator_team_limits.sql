-- Sandbox plan team limits count the owner and unique people across workspaces.
create or replace function public.invite_workspace_member(target_workspace uuid, target_email text, target_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare normalized_email text := lower(btrim(target_email)); owner_uuid uuid; current_price text; known_person boolean;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then raise exception 'Only owners and managers can invite teammates' using errcode='42501'; end if;
  if normalized_email is null or char_length(normalized_email) not between 3 and 254 or position('@' in normalized_email) <= 1 or target_role not in ('admin','member','maintenance','executive_housekeeper','reception') or target_role is null then raise exception 'Invalid invitation' using errcode='22023'; end if;
  select created_by into owner_uuid from public.workspaces where id=target_workspace;
  if owner_uuid is null then raise exception 'Workspace unavailable' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text,418294));
  select s.stripe_price_id into current_price from public.billing_subscriptions s where s.user_id=owner_uuid
    and s.stripe_price_id in ('sandbox_free_trial','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ')
    and ((s.status='active' and s.stripe_price_id<>'sandbox_free_trial') or (s.status='trialing' and s.trial_end>now()))
    order by s.updated_at desc, s.stripe_subscription_id desc limit 1;
  if current_price is null then raise exception 'An active sandbox trial or subscription is required.' using errcode='P0001'; end if;
  if exists (select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=normalized_email) then raise exception 'This person is already a member' using errcode='23505'; end if;
  if current_price in ('sandbox_free_trial','price_1UjOQXBuFp984Txnyd7RKGKZ','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh') then
    select exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id join auth.users u on u.id=m.user_id where w.created_by=owner_uuid and lower(u.email)=normalized_email)
      or exists(select 1 from public.workspace_invitations i join public.workspaces w on w.id=i.workspace_id where w.created_by=owner_uuid and i.status='pending' and i.email=normalized_email) into known_person;
    if not known_person and public.sandbox_trial_team_count(owner_uuid)>=(case when current_price='sandbox_free_trial' then 5 when current_price='price_1UgAJMBuFp984TxnNQJI9Jn7' then 2 when current_price='price_1UgAMGBuFp984TxniKRD3wxh' then 4 else 32 end) then raise exception 'Your plan team limit has been reached.' using errcode='P0001'; end if;
  end if;
  insert into public.workspace_invitations(workspace_id,email,role,invited_by) values(target_workspace,normalized_email,target_role,auth.uid());
end;
$$;

create or replace function public.accept_workspace_invitation(invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite public.workspace_invitations%rowtype; owner_uuid uuid; current_price text; already_member boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to accept' using errcode='42501'; end if;
  select i.* into invite from public.workspace_invitations i join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email where i.id=invitation_id and i.status='pending' for update of i;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  select created_by into owner_uuid from public.workspaces where id=invite.workspace_id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text,418294));
  select s.stripe_price_id into current_price from public.billing_subscriptions s where s.user_id=owner_uuid
    and s.stripe_price_id in ('sandbox_free_trial','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ')
    and ((s.status='active' and s.stripe_price_id<>'sandbox_free_trial') or (s.status='trialing' and s.trial_end>now()))
    order by s.updated_at desc, s.stripe_subscription_id desc limit 1;
  if current_price is null then raise exception 'An active sandbox trial or subscription is required.' using errcode='P0001'; end if;
  if current_price in ('sandbox_free_trial','price_1UjOQXBuFp984Txnyd7RKGKZ','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh') then
    select exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id where w.created_by=owner_uuid and m.user_id=auth.uid()) into already_member;
    if not already_member and public.sandbox_trial_team_count(owner_uuid)>(case when current_price='sandbox_free_trial' then 5 when current_price='price_1UgAJMBuFp984TxnNQJI9Jn7' then 2 when current_price='price_1UgAMGBuFp984TxniKRD3wxh' then 4 else 32 end) then raise exception 'Your plan team limit has been reached.' using errcode='P0001'; end if;
  end if;
  insert into public.workspace_members(workspace_id,user_id,role) values(invite.workspace_id,auth.uid(),invite.role) on conflict(workspace_id,user_id) do nothing;
  update public.workspace_invitations set status='accepted' where id=invite.id;
  return invite.workspace_id;
end;
$$;


