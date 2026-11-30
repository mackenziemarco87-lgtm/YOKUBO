-- Managers can name teammates and send private in-app messages.
alter table public.workspace_members add column display_name text
  check (display_name is null or char_length(btrim(display_name)) between 1 and 80);

create function public.set_workspace_member_name(target_workspace uuid, target_user uuid, new_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare member_role text; caller_role text; cleaned text := btrim(new_name);
begin
  select role into caller_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
  select role into member_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
  if auth.uid() is null or not public.has_workspace_role(target_workspace,array['owner','admin']::text[])
    or member_role is null or (member_role='owner' and caller_role <> 'owner') then
    raise exception 'Cannot change this name' using errcode='42501';
  end if;
  if cleaned is null or char_length(cleaned) not between 1 and 80 then
    raise exception 'Name must be between 1 and 80 characters' using errcode='22023';
  end if;
  update public.workspace_members set display_name=cleaned where workspace_id=target_workspace and user_id=target_user;
end;
$$;

create function public.list_workspace_team_details(target_workspace uuid)
returns table (user_id uuid, email text, role text, joined_at timestamptz, display_name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id,u.email::text,m.role,m.created_at,m.display_name
  from public.workspace_members m join auth.users u on u.id=m.user_id
  where m.workspace_id=target_workspace and public.has_workspace_role(target_workspace,array['owner','admin']::text[])
  order by m.created_at;
$$;

create table public.workspace_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  sender_id uuid not null references auth.users(id),
  recipient_id uuid not null references auth.users(id),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index workspace_messages_lookup_idx on public.workspace_messages(workspace_id,created_at desc);
alter table public.workspace_messages enable row level security;
revoke all on public.workspace_messages from public, anon, authenticated;
grant select on public.workspace_messages to authenticated;
create policy "Participants can read their messages" on public.workspace_messages for select to authenticated
  using (public.is_workspace_member(workspace_id) and (sender_id=auth.uid() or recipient_id=auth.uid()));

create function public.list_message_contacts(target_workspace uuid)
returns table (user_id uuid, display_name text, role text)
language sql stable security definer set search_path = '' as $$
  select m.user_id,
    coalesce(nullif(btrim(m.display_name),''),case when public.has_workspace_role(target_workspace,array['owner','admin']::text[]) then u.email::text end,'Team member '||left(m.user_id::text,8))
      || case when nullif(btrim(m.display_name),'') is not null and public.has_workspace_role(target_workspace,array['owner','admin']::text[]) then ' · '||coalesce(u.email::text,'') else '' end,
    m.role
  from public.workspace_members m join auth.users u on u.id=m.user_id
  where m.workspace_id=target_workspace and m.user_id<>auth.uid() and public.is_workspace_member(target_workspace)
    and (public.has_workspace_role(target_workspace,array['owner','admin']::text[]) or exists (
      select 1 from public.workspace_messages msg where msg.workspace_id=target_workspace
        and ((msg.sender_id=auth.uid() and msg.recipient_id=m.user_id) or (msg.recipient_id=auth.uid() and msg.sender_id=m.user_id))))
  order by 2;
$$;

create function public.send_workspace_message(target_workspace uuid, target_user uuid, message_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare cleaned text := btrim(message_body);
begin
  if auth.uid() is null or not public.is_workspace_member(target_workspace) or target_user=auth.uid()
    or not exists(select 1 from public.workspace_members m where m.workspace_id=target_workspace and m.user_id=target_user) then
    raise exception 'Recipient unavailable' using errcode='42501';
  end if;
  if cleaned is null or char_length(cleaned) not between 1 and 1000 then
    raise exception 'Message must be between 1 and 1000 characters' using errcode='22023';
  end if;
  if not public.has_workspace_role(target_workspace,array['owner','admin']::text[]) and not exists (
    select 1 from public.workspace_messages msg where msg.workspace_id=target_workspace
      and ((msg.sender_id=auth.uid() and msg.recipient_id=target_user) or (msg.recipient_id=auth.uid() and msg.sender_id=target_user))) then
    raise exception 'Staff can reply to an existing conversation' using errcode='42501';
  end if;
  insert into public.workspace_messages(workspace_id,sender_id,recipient_id,body) values(target_workspace,auth.uid(),target_user,cleaned);
end;
$$;

create function public.list_my_workspace_messages(target_workspace uuid)
returns table (id uuid, sender_id uuid, recipient_id uuid, sender_name text, recipient_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select msg.id,msg.sender_id,msg.recipient_id,
    coalesce(nullif(btrim(s.display_name),''),'Team member '||left(msg.sender_id::text,8)),
    coalesce(nullif(btrim(r.display_name),''),'Team member '||left(msg.recipient_id::text,8)),
    msg.body,msg.created_at
  from public.workspace_messages msg
  left join public.workspace_members s on s.workspace_id=msg.workspace_id and s.user_id=msg.sender_id
  left join public.workspace_members r on r.workspace_id=msg.workspace_id and r.user_id=msg.recipient_id
  where msg.workspace_id=target_workspace and public.is_workspace_member(target_workspace)
    and (msg.sender_id=auth.uid() or msg.recipient_id=auth.uid())
  order by msg.created_at desc limit 100;
$$;

revoke all on function public.set_workspace_member_name(uuid,uuid,text) from public, anon;
revoke all on function public.list_workspace_team_details(uuid) from public, anon;
revoke all on function public.list_message_contacts(uuid) from public, anon;
revoke all on function public.send_workspace_message(uuid,uuid,text) from public, anon;
revoke all on function public.list_my_workspace_messages(uuid) from public, anon;
grant execute on function public.set_workspace_member_name(uuid,uuid,text) to authenticated;
grant execute on function public.list_workspace_team_details(uuid) to authenticated;
grant execute on function public.list_message_contacts(uuid) to authenticated;
grant execute on function public.send_workspace_message(uuid,uuid,text) to authenticated;
grant execute on function public.list_my_workspace_messages(uuid) to authenticated;
