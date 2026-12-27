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

