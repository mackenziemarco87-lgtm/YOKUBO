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

