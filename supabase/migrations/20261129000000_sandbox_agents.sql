-- Test project only. Creates saved agent configurations, not live AI agents.
create table public.hotel_agents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  job text not null check (char_length(btrim(job)) between 1 and 120),
  instructions text not null check (char_length(btrim(instructions)) between 1 and 4000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index hotel_agents_workspace_idx on public.hotel_agents(workspace_id);
alter table public.hotel_agents enable row level security;
revoke all on public.hotel_agents from public, anon, authenticated;
grant select on public.hotel_agents to authenticated;
create policy "Workspace members can read their agents" on public.hotel_agents
  for select to authenticated using (public.is_workspace_member(workspace_id));

create or replace function public.create_hotel_agent(target_workspace_id uuid, agent_name text, agent_job text, agent_instructions text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
  agent_limit integer;
  new_id uuid;
begin
  if actor is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  if not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if agent_name is null or char_length(btrim(agent_name)) not between 1 and 80
     or agent_job is null or char_length(btrim(agent_job)) not between 1 and 120
     or agent_instructions is null or char_length(btrim(agent_instructions)) not between 1 and 4000 then
    raise exception 'Invalid agent details.' using errcode = '22023';
  end if;
  select created_by into owner_id from public.workspaces where id = target_workspace_id;
  if owner_id is null then raise exception 'Workspace not found.' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 418294));
  select case when status = 'trialing' and trial_end > pg_catalog.now() then 5
              when status = 'active' and stripe_price_id = 'price_1UgAJMBuFp984TxnNQJI9Jn7' then 3
              when status = 'active' and stripe_price_id = 'price_1UgAMGBuFp984TxniKRD3wxh' then 5 end
    into agent_limit from public.billing_subscriptions
    where user_id = owner_id
      and stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7', 'price_1UgAMGBuFp984TxniKRD3wxh')
      and (status = 'active' or (status = 'trialing' and trial_end > pg_catalog.now()))
    order by updated_at desc limit 1;
  if agent_limit is null then raise exception 'An active sandbox trial or subscription is required.' using errcode = 'P0001'; end if;
  if (select count(*) from public.hotel_agents a join public.workspaces w on w.id = a.workspace_id where w.created_by = owner_id) >= agent_limit then
    raise exception 'Your agent limit has been reached.' using errcode = 'P0001';
  end if;
  insert into public.hotel_agents (workspace_id, name, job, instructions, created_by)
    values (target_workspace_id, btrim(agent_name), btrim(agent_job), btrim(agent_instructions), actor)
    returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_hotel_agent(uuid,text,text,text) from public, anon;
grant execute on function public.create_hotel_agent(uuid,text,text,text) to authenticated;

