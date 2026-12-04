-- Pause workspace access only for owners whose separate sandbox trial ended
-- and who have not activated an eligible paid plan. Preserve all records.
create or replace function public.sandbox_workspace_access(target_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = target_workspace and (
      not exists (select 1 from public.billing_subscriptions t where t.user_id=w.created_by and t.stripe_price_id='sandbox_free_trial' and t.trial_end <= now())
      or exists (select 1 from public.billing_subscriptions s where s.user_id=w.created_by and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh') and (s.status='active' or (s.status='trialing' and s.trial_end > now())))
    )
  );
$$;
revoke all on function public.sandbox_workspace_access(uuid) from public, anon, authenticated;

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.sandbox_workspace_access(target_workspace_id) and exists (
    select 1 from public.workspace_members m where m.workspace_id=target_workspace_id and m.user_id=auth.uid()
  );
$$;

create or replace function public.has_workspace_role(target_workspace_id uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select public.sandbox_workspace_access(target_workspace_id) and exists (
    select 1 from public.workspace_members m where m.workspace_id=target_workspace_id and m.user_id=auth.uid()
      and (m.role=any(allowed_roles) or (m.role in ('executive_housekeeper','reception') and 'admin'=any(allowed_roles)))
  );
$$;

-- Show each member only their own workspace names and whether access is paused.
create or replace function public.list_my_sandbox_workspaces()
returns table (id uuid, name text, created_at timestamptz, role text, access_allowed boolean)
language sql stable security definer set search_path = '' as $$
  select w.id,w.name,w.created_at,m.role,public.sandbox_workspace_access(w.id)
  from public.workspace_members m join public.workspaces w on w.id=m.workspace_id
  where m.user_id=auth.uid() order by w.created_at;
$$;
revoke all on function public.list_my_sandbox_workspaces() from public, anon;
grant execute on function public.list_my_sandbox_workspaces() to authenticated;

-- This RPC uses direct membership checks rather than the shared role helper.
create or replace function public.remove_workspace_member(target_workspace uuid, target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare caller_role text; member_role text;
begin
  if not public.sandbox_workspace_access(target_workspace) then raise exception 'Workspace access paused' using errcode='42501'; end if;
  select role into caller_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
  select role into member_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user for update;
  if auth.uid() is null or caller_role is null or target_user=auth.uid() or member_role is null or member_role='owner'
    or not (caller_role='owner' or (caller_role in ('admin','executive_housekeeper','reception') and member_role in ('member','maintenance'))) then
    raise exception 'Cannot remove this team member' using errcode='42501';
  end if;
  delete from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
end;
$$;

