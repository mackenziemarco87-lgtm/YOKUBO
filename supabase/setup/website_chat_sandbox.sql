-- YOKUBO Test only. Run once in the test project.
-- This does not enable public website chat.
begin;

-- Server-only foundation for a future public website chat. No chat is enabled here.
create table public.website_chat_sandbox (
  agent_id uuid primary key references public.hotel_agents(id) on delete cascade,
  enabled boolean not null default false,
  public_id uuid not null default gen_random_uuid() unique
);
alter table public.website_chat_sandbox enable row level security;
revoke all on public.website_chat_sandbox from public, anon, authenticated;
grant select, insert, update on public.website_chat_sandbox to service_role;

create table public.website_chat_sandbox_usage (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  usage_day date not null,
  attempts integer not null check (attempts between 1 and 10),
  primary key (workspace_id, usage_day)
);
alter table public.website_chat_sandbox_usage enable row level security;
revoke all on public.website_chat_sandbox_usage from public, anon, authenticated;

-- Service-side calls must still check Origin at the HTTP layer and implement abuse protection.
create or replace function public.reserve_website_chat_sandbox(target_public_id uuid, request_origin text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target_workspace uuid; reserved integer;
begin
  if request_origin is null then return false; end if;
  select a.workspace_id into target_workspace
    from public.website_chat_sandbox p
    join public.hotel_agents a on a.id = p.agent_id
    join public.workspaces w on w.id = a.workspace_id
    where p.public_id = target_public_id and p.enabled = true
      and a.website_origin = request_origin
      and exists (select 1 from public.billing_subscriptions s where s.user_id = w.created_by
        and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh')
        and (s.status = 'active' or (s.status = 'trialing' and s.trial_end > pg_catalog.now())));
  if target_workspace is null then return false; end if;
  insert into public.website_chat_sandbox_usage(workspace_id, usage_day, attempts)
    values(target_workspace, (pg_catalog.now() at time zone 'UTC')::date, 1)
    on conflict(workspace_id, usage_day) do update set attempts = public.website_chat_sandbox_usage.attempts + 1
      where public.website_chat_sandbox_usage.attempts < 10
    returning attempts into reserved;
  return reserved is not null;
end;
$$;
revoke all on function public.reserve_website_chat_sandbox(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_website_chat_sandbox(uuid,text) to service_role;


-- Sandbox only: record Stripe's billing period for future usage allowances.
alter table public.billing_subscriptions add column if not exists current_period_start timestamptz;
alter table public.billing_subscriptions add column if not exists current_period_end timestamptz;


-- Sandbox foundation only. This table does not deduct credits or trigger charges.
create table public.ai_usage_periods (
  subscription_id text not null references public.billing_subscriptions(stripe_subscription_id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  units_used integer not null default 0 check (units_used >= 0),
  updated_at timestamptz not null default now(),
  primary key (subscription_id, period_start),
  constraint ai_usage_valid_period check (period_end > period_start)
);
alter table public.ai_usage_periods enable row level security;
revoke all on public.ai_usage_periods from public, anon, authenticated;
grant select on public.ai_usage_periods to authenticated;
create policy "Account owners can read their own usage" on public.ai_usage_periods
  for select to authenticated using (owner_id = (select auth.uid()));
grant select, insert, update on public.ai_usage_periods to service_role;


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


-- Sandbox management only. Public service also requires a separate server-side switch.
create or replace function public.manage_website_chat_sandbox(target_workspace_id uuid, target_agent_id uuid, turn_on boolean)
returns table (public_id uuid, enabled boolean) language plpgsql security definer set search_path = '' as $$
declare agent_origin text;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if turn_on is null then raise exception 'Invalid setting.' using errcode = '22023'; end if;
  select a.website_origin into agent_origin from public.hotel_agents a where a.id=target_agent_id and a.workspace_id=target_workspace_id;
  if not found then raise exception 'Agent not found.' using errcode = '42501'; end if;
  if turn_on and agent_origin is null then raise exception 'Add a website address first.' using errcode = '22023'; end if;
  return query insert into public.website_chat_sandbox as c (agent_id, enabled)
    values(target_agent_id, turn_on)
    on conflict(agent_id) do update set enabled=excluded.enabled
    returning c.public_id, c.enabled;
end;
$$;
revoke all on function public.manage_website_chat_sandbox(uuid,uuid,boolean) from public, anon;
grant execute on function public.manage_website_chat_sandbox(uuid,uuid,boolean) to authenticated;

create or replace function public.website_chat_sandbox_status(target_workspace_id uuid)
returns table (agent_id uuid, public_id uuid, enabled boolean) language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  return query select c.agent_id,c.public_id,c.enabled from public.website_chat_sandbox c
    join public.hotel_agents a on a.id=c.agent_id where a.workspace_id=target_workspace_id;
end;
$$;
revoke all on function public.website_chat_sandbox_status(uuid) from public, anon;
grant execute on function public.website_chat_sandbox_status(uuid) to authenticated;


-- Sandbox-only service rate limit. IP addresses are HMACed before reaching the database.
create table public.website_chat_rate_limits (
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  minute_start timestamptz not null,
  attempts integer not null check (attempts between 1 and 5),
  primary key(visitor_hash, minute_start)
);
alter table public.website_chat_rate_limits enable row level security;
revoke all on public.website_chat_rate_limits from public, anon, authenticated;

create or replace function public.reserve_website_chat_rate(visitor_hash_value text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare reserved integer;
begin
  if visitor_hash_value is null or visitor_hash_value !~ '^[0-9a-f]{64}$' then return false; end if;
  -- Keep only recent buckets. Every call touches at most the small sandbox table.
  delete from public.website_chat_rate_limits where minute_start < now() - interval '2 hours';
  insert into public.website_chat_rate_limits(visitor_hash,minute_start,attempts)
    values(visitor_hash_value,pg_catalog.date_trunc('minute',now()),1)
    on conflict(visitor_hash,minute_start) do update set attempts=public.website_chat_rate_limits.attempts+1
      where public.website_chat_rate_limits.attempts < 5
    returning attempts into reserved;
  return reserved is not null;
end;
$$;
revoke all on function public.reserve_website_chat_rate(text) from public, anon, authenticated;
grant execute on function public.reserve_website_chat_rate(text) to service_role;

commit;

