-- Additive live workspace routing and platform administration.
-- Existing subscriptions, prices, workspace rows and Stripe configuration are not changed.
begin;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.platform_admins p where p.user_id = auth.uid()
  )
$$;
revoke all on function public.is_platform_admin() from public, anon, authenticated;
grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.admin_live_subscriptions()
returns table(account_email text, plan_price_id text, subscription_status text,
  period_end timestamptz, trial_ends timestamptz, last_updated timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
    select u.email::text, s.stripe_price_id, s.status,
      s.current_period_end, s.trial_end, s.updated_at
    from public.billing_subscriptions s
    join auth.users u on u.id = s.user_id
    order by s.updated_at desc nulls last
    limit 200;
end;
$$;
revoke all on function public.admin_live_subscriptions() from public, anon, authenticated;
grant execute on function public.admin_live_subscriptions() to authenticated;

-- Only members may learn a workspace's experience. Only an active Hotel plan
-- unlocks the hotel experience; Pro, Premium and legacy/no-plan use business.
create or replace function public.live_workspace_experience(target_workspace uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when public.live_owner_plan(w.created_by) = 'hotel'
    then 'hotel' else 'business' end
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where w.id = target_workspace and m.user_id = auth.uid()
  limit 1
$$;
revoke all on function public.live_workspace_experience(uuid) from public, anon, authenticated;
grant execute on function public.live_workspace_experience(uuid) to authenticated;

create or replace function public.list_my_live_workspace_experiences()
returns table(workspace_id uuid, experience text)
language sql stable security definer set search_path = '' as $$
  select w.id, case when public.live_owner_plan(w.created_by) = 'hotel'
    then 'hotel' else 'business' end
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where m.user_id = auth.uid()
$$;
revoke all on function public.list_my_live_workspace_experiences() from public, anon, authenticated;
grant execute on function public.list_my_live_workspace_experiences() to authenticated;

create or replace function public.is_live_hotel_workspace(target_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.workspaces w
    join public.workspace_members m on m.workspace_id = w.id
    where w.id = target_workspace and m.user_id = auth.uid()
      and public.live_owner_plan(w.created_by) = 'hotel'
  )
$$;
revoke all on function public.is_live_hotel_workspace(uuid) from public, anon, authenticated;
grant execute on function public.is_live_hotel_workspace(uuid) to authenticated;

-- The existing live function already checks owner/admin role, active plan and
-- the account-wide agent limit. Restore its intended authenticated grant only.
revoke all on function public.create_hotel_agent(uuid,text,text,text) from public, anon;
grant execute on function public.create_hotel_agent(uuid,text,text,text) to authenticated;

commit;


