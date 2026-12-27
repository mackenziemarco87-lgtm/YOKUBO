-- Page conversations by their latest message while keeping workspace RLS in force.
create index if not exists sandbox_chat_messages_workspace_conversation_id_idx
  on public.sandbox_chat_messages(workspace_id, conversation_id, id desc);

create or replace function public.list_sandbox_conversation_page(target_workspace uuid, before_id bigint default null)
returns table (id bigint, agent_id uuid, conversation_id uuid, role text, content text, created_at timestamptz, message_total bigint, next_cursor text)
language sql stable security invoker set search_path = '' as $$
  with grouped as (
    select m.conversation_id, max(m.id) as last_id
    from public.sandbox_chat_messages m
    where m.workspace_id = target_workspace
    group by m.conversation_id
  ), candidates as (
    select g.conversation_id, g.last_id from grouped g
    where before_id is null or g.last_id < before_id
    order by g.last_id desc limit 11
  ), selected as (
    select c.conversation_id, c.last_id from candidates c order by c.last_id desc limit 10
  ), metadata as (
    select case when (select count(*) from candidates) > 10 then (select min(s.last_id)::text from selected s) else null end as next_cursor
  )
  select messages.id, messages.agent_id, messages.conversation_id, messages.role, messages.content, messages.created_at, messages.message_total, metadata.next_cursor
  from selected s cross join metadata
  cross join lateral (
    select m.id, m.agent_id, m.conversation_id, m.role, m.content, m.created_at, count(*) over () as message_total
    from public.sandbox_chat_messages m
    where m.workspace_id = target_workspace and m.conversation_id = s.conversation_id
    order by m.id desc limit 100
  ) messages
  order by s.last_id desc, messages.id desc;
$$;
revoke all on function public.list_sandbox_conversation_page(uuid,bigint) from public, anon;
grant execute on function public.list_sandbox_conversation_page(uuid,bigint) to authenticated;

