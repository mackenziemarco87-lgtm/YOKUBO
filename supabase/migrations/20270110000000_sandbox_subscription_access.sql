-- Sandbox only: preserve legacy workspaces with no recognized billing record.
-- Once a workspace owner has a recognized test plan, require a current entitlement.
-- Existing records are preserved when access is paused.
create or replace function public.sandbox_workspace_access(target_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspaces w where w.id = target_workspace and (
      not exists (
        select 1 from public.billing_subscriptions s where s.user_id = w.created_by
          and s.stripe_price_id in ('sandbox_free_trial','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ')
      )
      or exists (
        select 1 from public.billing_subscriptions s where s.user_id = w.created_by and (
          (s.stripe_price_id = 'sandbox_free_trial' and s.status = 'trialing' and s.trial_end > now())
          or (s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ') and (
            (s.status = 'trialing' and s.trial_end > now())
            or (s.status = 'active' and s.current_period_end > now())
          ))
        )
      )
    )
  );
$$;
revoke all on function public.sandbox_workspace_access(uuid) from public, anon, authenticated;
