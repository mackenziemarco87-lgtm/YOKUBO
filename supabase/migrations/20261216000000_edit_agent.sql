-- Creators can refine an agent inside their own workspace.
create or replace function public.update_hotel_agent(target_workspace_id uuid, target_agent_id uuid, agent_name text, agent_job text, agent_instructions text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if agent_name is null or char_length(btrim(agent_name)) not between 1 and 80
     or agent_job is null or char_length(btrim(agent_job)) not between 1 and 120
     or agent_instructions is null or char_length(btrim(agent_instructions)) not between 1 and 4000 then
    raise exception 'Invalid agent details.' using errcode = '22023';
  end if;
  update public.hotel_agents set name = btrim(agent_name), job = btrim(agent_job), instructions = btrim(agent_instructions)
    where id = target_agent_id and workspace_id = target_workspace_id;
  if not found then raise exception 'Agent not found.' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.update_hotel_agent(uuid,uuid,text,text,text) from public, anon;
grant execute on function public.update_hotel_agent(uuid,uuid,text,text,text) to authenticated;

