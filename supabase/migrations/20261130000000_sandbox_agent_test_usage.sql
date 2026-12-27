-- Isolated sandbox only. Bound test requests per signed-in account, per UTC day.
create table public.agent_test_daily_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  attempts integer not null check (attempts between 1 and 10),
  primary key (user_id, usage_day)
);
alter table public.agent_test_daily_usage enable row level security;
revoke all on public.agent_test_daily_usage from public, anon, authenticated;

create or replace function public.reserve_agent_test(target_agent_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
  remaining integer;
begin
  if actor is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  select w.created_by into owner_id from public.hotel_agents a
    join public.workspaces w on w.id = a.workspace_id
    where a.id = target_agent_id and public.is_workspace_member(w.id);
  if owner_id is null then raise exception 'Agent not available.' using errcode = '42501'; end if;
  if not exists (select 1 from public.billing_subscriptions s where s.user_id=owner_id
    and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh')
    and (s.status='active' or (s.status='trialing' and s.trial_end > pg_catalog.now()))) then
    raise exception 'Active test subscription required.' using errcode = '42501';
  end if;
  insert into public.agent_test_daily_usage(user_id,usage_day,attempts)
    values(actor,(pg_catalog.now() at time zone 'UTC')::date,1)
    on conflict(user_id,usage_day) do update set attempts=public.agent_test_daily_usage.attempts+1
      where public.agent_test_daily_usage.attempts < 10
    returning attempts into remaining;
  return remaining is not null;
end;
$$;
revoke all on function public.reserve_agent_test(uuid) from public, anon;
grant execute on function public.reserve_agent_test(uuid) to authenticated;

