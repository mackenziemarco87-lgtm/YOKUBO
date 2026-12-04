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

