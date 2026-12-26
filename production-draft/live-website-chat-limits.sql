-- Draft only. Public website chat requires separate deployment and edge controls.
-- No browser role can read or mutate these tables or execute the limiter.
create table if not exists public.live_website_chat (
  public_id uuid primary key default gen_random_uuid(),
  agent_id uuid not null unique references public.hotel_agents(id) on delete cascade,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.live_website_chat enable row level security;
revoke all on public.live_website_chat from public,anon,authenticated;

create table if not exists public.live_website_chat_rate (
  public_id uuid not null references public.live_website_chat(public_id) on delete cascade,
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  attempts integer not null check (attempts between 1 and 10),
  primary key(public_id,visitor_hash,window_start)
);
alter table public.live_website_chat_rate enable row level security;
revoke all on public.live_website_chat_rate from public,anon,authenticated;
create index if not exists live_website_chat_rate_window_idx on public.live_website_chat_rate(window_start);

-- One counter per agent limits aggregate traffic even when requests use many IPs.
create table if not exists public.live_website_chat_agent_rate (
  public_id uuid primary key references public.live_website_chat(public_id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null check (attempts between 1 and 120)
);
alter table public.live_website_chat_agent_rate enable row level security;
revoke all on public.live_website_chat_agent_rate from public,anon,authenticated;

create or replace function public.reserve_live_website_rate(target_id uuid, visitor_hash_value text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare minute_start timestamptz := pg_catalog.date_trunc('minute',now());
begin
  if target_id is null or visitor_hash_value is null or visitor_hash_value !~ '^[0-9a-f]{64}$' then return false; end if;
  if not exists(select 1 from public.live_website_chat c join public.hotel_agents a on a.id=c.agent_id
    where c.public_id=target_id and c.enabled and public.live_workspace_access(a.workspace_id)) then return false; end if;
  -- Enforce the aggregate cap before creating visitor rows. Otherwise a
  -- distributed flood could keep creating rows after the agent cap is hit.
  insert into public.live_website_chat_agent_rate(public_id,window_start,attempts)
    values(target_id,minute_start,1)
    on conflict(public_id) do update set
      window_start=excluded.window_start,
      attempts=case when public.live_website_chat_agent_rate.window_start=excluded.window_start then public.live_website_chat_agent_rate.attempts+1 else 1 end
    where public.live_website_chat_agent_rate.window_start<>excluded.window_start or public.live_website_chat_agent_rate.attempts<120;
  if not found then return false; end if;
  insert into public.live_website_chat_rate(public_id,visitor_hash,window_start,attempts)
    values(target_id,visitor_hash_value,minute_start,1)
    on conflict(public_id,visitor_hash,window_start) do update set attempts=public.live_website_chat_rate.attempts+1
    where public.live_website_chat_rate.attempts<10;
  return found;
end $$;
revoke all on function public.reserve_live_website_rate(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_live_website_rate(uuid,text) to service_role;

-- Must be invoked by the production maintenance worker; no automatic job is
-- installed by this draft. Hashes older than a day have no rate-limit purpose.
create or replace function public.prune_live_website_rate()
returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  delete from public.live_website_chat_rate where window_start<now()-interval '1 day';
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke all on function public.prune_live_website_rate() from public,anon,authenticated;
grant execute on function public.prune_live_website_rate() to service_role;
