-- Aggregate test conversations only, with the same manager check as the inbox.
create or replace function public.sandbox_workspace_performance(target_workspace uuid)
returns table (agent_id uuid, agent_name text, conversations bigint, visitor_messages bigint, ai_replies bigint, latest_message timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode = '42501';
  end if;
  return query select a.id, a.name, count(distinct m.conversation_id),
    count(*) filter (where m.role = 'visitor'), count(*) filter (where m.role = 'assistant'), max(m.created_at)
  from public.hotel_agents a left join public.sandbox_chat_messages m
    on m.agent_id=a.id and m.workspace_id=a.workspace_id and m.created_at >= now() - interval '30 days'
  where a.workspace_id=target_workspace group by a.id,a.name order by a.name,a.id;
end;
$$;
revoke all on function public.sandbox_workspace_performance(uuid) from public, anon;
grant execute on function public.sandbox_workspace_performance(uuid) to authenticated;
