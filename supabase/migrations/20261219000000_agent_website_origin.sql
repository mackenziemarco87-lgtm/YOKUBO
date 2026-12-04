-- Store an approved HTTPS website origin. This does not enable public chat.
alter table public.hotel_agents add column if not exists website_origin text;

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

