-- Draft: requires live workspace authorization helpers.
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


create or replace function public.update_agent_website_settings(target_workspace_id uuid, target_agent_id uuid, business_name text, greeting text, color text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if business_name is null or char_length(btrim(business_name)) not between 1 and 60
    or greeting is null or char_length(btrim(greeting)) not between 1 and 160
    or color is null or color not in ('#087e83','#3158a6','#7746a1','#324c42') then
    raise exception 'Invalid website settings.' using errcode = '22023';
  end if;
  update public.hotel_agents set website_business_name = btrim(business_name), website_greeting = btrim(greeting), website_color = color
    where id = target_agent_id and workspace_id = target_workspace_id;
  if not found then raise exception 'Agent not found.' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.update_agent_website_settings(uuid,uuid,text,text,text) from public, anon;
grant execute on function public.update_agent_website_settings(uuid,uuid,text,text,text) to authenticated;


create or replace function public.update_agent_website_origin(target_workspace_id uuid, target_agent_id uuid, site_origin text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if site_origin is not null and (char_length(site_origin) > 253 or site_origin !~ '^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$') then
    raise exception 'Enter a valid HTTPS website origin.' using errcode = '22023';
  end if;
  update public.hotel_agents set website_origin = site_origin where id = target_agent_id and workspace_id = target_workspace_id;
  if not found then raise exception 'Agent not found.' using errcode = '42501'; end if;
end;
$$;
revoke all on function public.update_agent_website_origin(uuid,uuid,text) from public, anon;
grant execute on function public.update_agent_website_origin(uuid,uuid,text) to authenticated;

