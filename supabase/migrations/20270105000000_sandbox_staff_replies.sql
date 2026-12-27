-- Sandbox-only staff replies. This does not send an email or message to another channel.
alter table public.sandbox_chat_messages drop constraint if exists sandbox_chat_messages_role_check;
alter table public.sandbox_chat_messages add constraint sandbox_chat_messages_role_check check (role in ('visitor', 'assistant', 'staff'));

create or replace function public.send_sandbox_staff_reply(target_workspace uuid, target_conversation uuid, reply_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare target_agent uuid;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode = '42501';
  end if;
  if reply_text is null or char_length(btrim(reply_text)) not between 1 and 1000 then
    raise exception 'Invalid reply' using errcode = '22023';
  end if;
  select m.agent_id into target_agent from public.sandbox_chat_messages m
    where m.workspace_id = target_workspace and m.conversation_id = target_conversation and m.role = 'visitor'
    order by m.id limit 1;
  if target_agent is null then raise exception 'Conversation unavailable' using errcode = '22023'; end if;
  insert into public.sandbox_chat_messages(workspace_id,agent_id,conversation_id,role,content)
    values(target_workspace,target_agent,target_conversation,'staff',btrim(reply_text));
end;
$$;
revoke all on function public.send_sandbox_staff_reply(uuid,uuid,text) from public, anon;
grant execute on function public.send_sandbox_staff_reply(uuid,uuid,text) to authenticated;

