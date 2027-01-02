-- Test project only: preview the workspace type without changing subscriptions.
begin;
create or replace function public.sandbox_workspace_experience(target_workspace uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when exists (
    select 1 from public.billing_subscriptions s
    where s.user_id = w.created_by
      and s.stripe_price_id in ('price_1UjOQXBuFp984Txnyd7RKGKZ','price_1UqARrBuFp984TxngLWVBMMl')
      and ((s.status = 'active' and s.current_period_end > now())
        or (s.status = 'trialing' and s.trial_end > now()))
  ) then 'hotel' else 'business' end
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where w.id = target_workspace and m.user_id = auth.uid()
  limit 1
$$;
revoke all on function public.sandbox_workspace_experience(uuid) from public, anon, authenticated;
grant execute on function public.sandbox_workspace_experience(uuid) to authenticated;

create or replace function public.list_my_sandbox_workspace_experiences()
returns table(workspace_id uuid, experience text)
language sql stable security definer set search_path = '' as $$
  select w.id, public.sandbox_workspace_experience(w.id)
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where m.user_id = auth.uid()
$$;
revoke all on function public.list_my_sandbox_workspace_experiences() from public, anon, authenticated;
grant execute on function public.list_my_sandbox_workspace_experiences() to authenticated;
commit;
