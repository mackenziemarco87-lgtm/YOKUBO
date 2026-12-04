-- Sandbox-only credit reservations. No payment or public endpoint is created.
create table public.ai_credit_reservations (
  request_id uuid primary key,
  subscription_id text not null,
  period_start timestamptz not null,
  status text not null check (status in ('pending','completed')),
  created_at timestamptz not null default now(),
  foreign key (subscription_id, period_start) references public.ai_usage_periods(subscription_id, period_start) on delete cascade
);
alter table public.ai_credit_reservations enable row level security;
revoke all on public.ai_credit_reservations from public, anon, authenticated;

-- Service callers resolve the agent and provide a fresh request ID. This is not exposed to browsers.
create or replace function public.reserve_ai_answer_credit(target_agent uuid, request_uuid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare owner_uuid uuid; sub public.billing_subscriptions%rowtype; allowance integer; reserved_count integer;
begin
  if request_uuid is null then return 'invalid'; end if;
  select w.created_by into owner_uuid from public.hotel_agents a join public.workspaces w on w.id = a.workspace_id where a.id = target_agent;
  if owner_uuid is null then return 'unavailable'; end if;
  -- The owner lock serializes reservations across the owner's workspaces and plans.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text, 773501));
  select * into sub from public.billing_subscriptions s where s.user_id = owner_uuid
    and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh')
    and (s.status = 'active' or (s.status = 'trialing' and s.trial_end > now()))
    order by s.updated_at desc, s.stripe_subscription_id desc limit 1;
  if not found then return 'unavailable'; end if;
  if sub.current_period_start is null or sub.current_period_end is null or sub.current_period_start > now() or sub.current_period_end <= now() then return 'period_unavailable'; end if;
  allowance := case when sub.status = 'trialing' then 500 when sub.stripe_price_id = 'price_1UgAJMBuFp984TxnNQJI9Jn7' then 1000 else 3000 end;
  if exists (select 1 from public.ai_credit_reservations r where r.request_id = request_uuid) then return 'duplicate'; end if;
  insert into public.ai_usage_periods(subscription_id,owner_id,period_start,period_end)
    values(sub.stripe_subscription_id,owner_uuid,sub.current_period_start,sub.current_period_end)
    on conflict(subscription_id,period_start) do update set period_end = excluded.period_end;
  delete from public.ai_credit_reservations r where r.subscription_id = sub.stripe_subscription_id and r.period_start = sub.current_period_start and r.status = 'pending' and r.created_at < now() - interval '2 minutes';
  select count(*) into reserved_count from public.ai_credit_reservations r where r.subscription_id = sub.stripe_subscription_id and r.period_start = sub.current_period_start and r.status = 'pending';
  if (select units_used from public.ai_usage_periods where subscription_id = sub.stripe_subscription_id and period_start = sub.current_period_start) + reserved_count >= allowance then return 'limit'; end if;
  insert into public.ai_credit_reservations(request_id,subscription_id,period_start,status) values(request_uuid,sub.stripe_subscription_id,sub.current_period_start,'pending');
  return 'reserved';
end;
$$;

-- Finish only after the provider returns a usable answer. A failed request releases its reservation.
create or replace function public.finish_ai_answer_credit(request_uuid uuid, answered boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare reservation public.ai_credit_reservations%rowtype; owner_uuid uuid;
begin
  select p.owner_id into owner_uuid from public.ai_credit_reservations r join public.ai_usage_periods p on p.subscription_id=r.subscription_id and p.period_start=r.period_start where r.request_id=request_uuid;
  if not found then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text, 773501));
  select * into reservation from public.ai_credit_reservations where request_id=request_uuid for update;
  if not found or reservation.status <> 'pending' then return false; end if;
  if answered is true then
    update public.ai_credit_reservations set status='completed' where request_id=request_uuid;
    update public.ai_usage_periods set units_used=units_used+1, updated_at=now() where subscription_id=reservation.subscription_id and period_start=reservation.period_start;
  else
    delete from public.ai_credit_reservations where request_id=request_uuid;
  end if;
  return true;
end;
$$;
revoke all on function public.reserve_ai_answer_credit(uuid,uuid) from public, anon, authenticated;
revoke all on function public.finish_ai_answer_credit(uuid,boolean) from public, anon, authenticated;
grant execute on function public.reserve_ai_answer_credit(uuid,uuid) to service_role;
grant execute on function public.finish_ai_answer_credit(uuid,boolean) to service_role;

