-- A creator's business information belongs to an agent and its workspace.
alter table public.hotel_agents add column if not exists knowledge text not null default '';
alter table public.hotel_agents add constraint hotel_agents_knowledge_length check (char_length(knowledge) <= 12000);

create or replace function public.update_agent_knowledge(target_workspace_id uuid, target_agent_id uuid, agent_knowledge text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if agent_knowledge is null or char_length(agent_knowledge) > 12000 then
    raise exception 'Invalid knowledge.' using errcode = '22023';
  end if;
  update public.hotel_agents set knowledge = btrim(agent_knowledge)
    where id = target_agent_id and workspace_id = target_workspace_id;
  if not found then raise exception 'Agent not found.' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.update_agent_knowledge(uuid,uuid,text) from public, anon;
grant execute on function public.update_agent_knowledge(uuid,uuid,text) to authenticated;

