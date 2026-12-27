-- Sandbox-only conversation history. The browser sends a random session ID;
-- service-role code records the pair only after a successful AI answer.
create table if not exists public.sandbox_chat_messages (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  agent_id uuid not null references public.hotel_agents(id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('visitor', 'assistant')),
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists sandbox_chat_messages_workspace_time_idx on public.sandbox_chat_messages(workspace_id, created_at desc);
alter table public.sandbox_chat_messages enable row level security;
revoke all on public.sandbox_chat_messages from public, anon, authenticated;
grant select on public.sandbox_chat_messages to authenticated;
grant select, insert on public.sandbox_chat_messages to service_role;
grant usage, select on sequence public.sandbox_chat_messages_id_seq to service_role;
create policy "Managers can read sandbox chat history" on public.sandbox_chat_messages for select to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin']::text[]));

create or replace function public.clear_sandbox_chat_conversation(target_workspace uuid, target_conversation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode='42501';
  end if;
  delete from public.sandbox_chat_messages where workspace_id=target_workspace and conversation_id=target_conversation;
end;
$$;
revoke all on function public.clear_sandbox_chat_conversation(uuid,uuid) from public, anon;
grant execute on function public.clear_sandbox_chat_conversation(uuid,uuid) to authenticated;

