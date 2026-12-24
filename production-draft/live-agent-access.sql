-- Apply only after the production hotel_agents schema and live workspace access.
create or replace function public.create_hotel_agent(target_workspace_id uuid, agent_name text, agent_job text, agent_instructions text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); owner_id uuid; plan text; agent_limit integer; new_id uuid;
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
  select created_by into owner_id from public.workspaces where id=target_workspace_id;
  if owner_id is null then raise exception 'Workspace not found.' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,418294));
  plan := public.live_owner_plan(owner_id);
  agent_limit := case plan when 'pro' then 3 when 'premium' then 5 when 'hotel' then 3 end;
  if agent_limit is null then raise exception 'An active subscription is required.' using errcode = 'P0001'; end if;
  if (select count(*) from public.hotel_agents a join public.workspaces w on w.id=a.workspace_id where w.created_by=owner_id) >= agent_limit then
    raise exception 'Your agent limit has been reached.' using errcode = 'P0001';
  end if;
  insert into public.hotel_agents(workspace_id,name,job,instructions,created_by)
    values(target_workspace_id,btrim(agent_name),btrim(agent_job),btrim(agent_instructions),actor) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.create_hotel_agent(uuid,text,text,text) from public,anon;
grant execute on function public.create_hotel_agent(uuid,text,text,text) to authenticated;
