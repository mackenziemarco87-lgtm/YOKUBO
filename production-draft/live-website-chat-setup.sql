-- Draft only. Apply with the live workspace helpers and website-chat tables.
create or replace function public.set_live_website_chat(target_agent uuid, enable_chat boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare agent_workspace uuid; saved_origin text; public_key uuid;
begin
  if auth.uid() is null or target_agent is null or enable_chat is null then
    raise exception 'Sign in and select an agent' using errcode='42501';
  end if;
  select a.workspace_id,a.website_origin into agent_workspace,saved_origin from public.hotel_agents a where a.id=target_agent;
  if agent_workspace is null or not public.has_workspace_role(agent_workspace,array['owner','admin']::text[]) then
    raise exception 'Agent unavailable' using errcode='42501';
  end if;
  if enable_chat and (saved_origin is null or saved_origin !~ '^https://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]{1,5})?$') then
    raise exception 'Save a valid HTTPS website origin first' using errcode='22023';
  end if;
  insert into public.live_website_chat(agent_id,enabled) values(target_agent,enable_chat)
    on conflict(agent_id) do update set enabled=excluded.enabled
    returning public_id into public_key;
  return public_key;
end $$;
revoke all on function public.set_live_website_chat(uuid,boolean) from public,anon;
grant execute on function public.set_live_website_chat(uuid,boolean) to authenticated;

create or replace function public.live_website_chat_status(target_agent uuid)
returns table(public_id uuid,enabled boolean) language plpgsql stable security definer set search_path = '' as $$
declare agent_workspace uuid;
begin
  select a.workspace_id into agent_workspace from public.hotel_agents a where a.id=target_agent;
  if auth.uid() is null or agent_workspace is null or not public.has_workspace_role(agent_workspace,array['owner','admin']::text[]) then
    raise exception 'Agent unavailable' using errcode='42501';
  end if;
  return query select c.public_id,c.enabled from public.live_website_chat c where c.agent_id=target_agent;
end $$;
revoke all on function public.live_website_chat_status(uuid) from public,anon;
grant execute on function public.live_website_chat_status(uuid) to authenticated;
