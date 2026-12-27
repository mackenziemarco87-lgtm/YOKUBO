-- Test project: website appearance settings; no public publishing is enabled.
alter table public.hotel_agents add column if not exists website_business_name text not null default 'Your business';
alter table public.hotel_agents add column if not exists website_greeting text not null default 'Hello! How can I help you today?';
alter table public.hotel_agents add column if not exists website_color text not null default '#087e83';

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

