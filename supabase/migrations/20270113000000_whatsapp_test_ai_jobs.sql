-- Sandbox-only: reserve each inbound message at most once and cap test attempts.
create table if not exists public.whatsapp_test_ai_jobs (
  meta_message_id text primary key references public.whatsapp_test_messages(meta_message_id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  status text not null default 'claimed' check (status in ('claimed','sending','sent','failed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.whatsapp_test_ai_jobs enable row level security;
revoke all on public.whatsapp_test_ai_jobs from public, anon, authenticated;
grant select, update on public.whatsapp_test_ai_jobs to service_role;
create or replace function public.claim_whatsapp_test_ai(target_message text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare ws uuid; inserted text;
begin
  select m.workspace_id into ws from public.whatsapp_test_messages m
  join public.whatsapp_test_connections c on c.phone_number_id=m.phone_number_id and c.workspace_id=m.workspace_id and c.agent_id=m.agent_id
  where m.meta_message_id=target_message and m.direction='incoming' and c.enabled and c.phone_number_id='1506765242519516';
  if ws is null then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ws::text, 90813));
  if (select count(*) from public.whatsapp_test_ai_jobs j where j.workspace_id=ws and j.created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') >= 10 then return false; end if;
  insert into public.whatsapp_test_ai_jobs(meta_message_id,workspace_id) values(target_message,ws) on conflict do nothing returning meta_message_id into inserted;
  return inserted is not null;
end;
$$;
revoke all on function public.claim_whatsapp_test_ai(text) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_test_ai(text) to service_role;
