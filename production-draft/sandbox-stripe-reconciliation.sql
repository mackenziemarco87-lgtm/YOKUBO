-- ISOLATED SANDBOX ONLY. Never apply to production.
-- Draft only. Service-only leases serialize reconciliation by subscription.
create table if not exists public.sandbox_stripe_reconciliation_leases (
  subscription_id text primary key,
  token uuid not null,
  expires_at timestamptz not null
);
alter table public.sandbox_stripe_reconciliation_leases enable row level security;
revoke all on public.sandbox_stripe_reconciliation_leases from public, anon, authenticated;

create or replace function public.claim_sandbox_stripe_reconciliation(p_subscription_id text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare lease_token uuid := pg_catalog.gen_random_uuid(); acquired uuid;
begin
  if p_subscription_id is null or p_subscription_id !~ '^sub_[A-Za-z0-9]+$' then raise exception 'Invalid subscription' using errcode = '22023'; end if;
  insert into public.sandbox_stripe_reconciliation_leases(subscription_id,token,expires_at)
  values(p_subscription_id,lease_token,pg_catalog.clock_timestamp()+interval '5 minutes')
  on conflict (subscription_id) do update set token=excluded.token,expires_at=excluded.expires_at
  where public.sandbox_stripe_reconciliation_leases.expires_at <= pg_catalog.clock_timestamp()
  returning token into acquired;
  return acquired;
end $$;

create or replace function public.finish_sandbox_stripe_reconciliation(p_subscription_id text,p_token uuid,p_user_id uuid,p_customer_id text,p_price_id text,p_status text,p_trial_end timestamptz,p_period_start timestamptz,p_period_end timestamptz,p_cancel boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare lease public.sandbox_stripe_reconciliation_leases%rowtype; existing public.billing_subscriptions%rowtype;
begin
  select * into lease from public.sandbox_stripe_reconciliation_leases where subscription_id=p_subscription_id for update;
  if not found or p_token is null or lease.token<>p_token or lease.expires_at<=pg_catalog.clock_timestamp() then return false; end if;
  if p_user_id is null or p_customer_id is null or p_customer_id !~ '^cus_[A-Za-z0-9]+$' or p_price_id is null or p_price_id not in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ','price_1UqARdBuFp984Txnise3AvdP','price_1UqARrBuFp984TxngLWVBMMl') or p_status is null or p_status not in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused') or p_period_start is null or p_period_end is null or p_period_end <= p_period_start or p_cancel is null then raise exception 'Invalid subscription data' using errcode='22023'; end if;
  select * into existing from public.billing_subscriptions where stripe_subscription_id=p_subscription_id for update;
  if found and (existing.user_id<>p_user_id or existing.stripe_customer_id<>p_customer_id) then raise exception 'Subscription ownership mismatch' using errcode='42501'; end if;
  insert into public.billing_subscriptions(stripe_subscription_id,user_id,stripe_customer_id,stripe_price_id,status,trial_end,current_period_start,current_period_end,cancel_at_period_end,updated_at)
  values(p_subscription_id,p_user_id,p_customer_id,p_price_id,p_status,p_trial_end,p_period_start,p_period_end,p_cancel,pg_catalog.now())
  on conflict(stripe_subscription_id) do update set stripe_price_id=excluded.stripe_price_id,status=excluded.status,trial_end=excluded.trial_end,current_period_start=excluded.current_period_start,current_period_end=excluded.current_period_end,cancel_at_period_end=excluded.cancel_at_period_end,updated_at=excluded.updated_at
  where public.billing_subscriptions.user_id=excluded.user_id and public.billing_subscriptions.stripe_customer_id=excluded.stripe_customer_id;
  if not found then raise exception 'Subscription ownership mismatch' using errcode='42501'; end if;
  delete from public.sandbox_stripe_reconciliation_leases where subscription_id=p_subscription_id and token=p_token;
  return true;
end $$;
revoke all on function public.claim_sandbox_stripe_reconciliation(text) from public,anon,authenticated;
revoke all on function public.finish_sandbox_stripe_reconciliation(text,uuid,uuid,text,text,text,timestamptz,timestamptz,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.claim_sandbox_stripe_reconciliation(text) to service_role;
grant execute on function public.finish_sandbox_stripe_reconciliation(text,uuid,uuid,text,text,text,timestamptz,timestamptz,timestamptz,boolean) to service_role;

