-- Sandbox inbox flags: scoped to the same manager access as the messages.
create table if not exists public.sandbox_conversation_flags (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  conversation_id uuid not null,
  needs_followup boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, conversation_id)
);
alter table public.sandbox_conversation_flags enable row level security;
revoke all on public.sandbox_conversation_flags from public, anon, authenticated;
grant select on public.sandbox_conversation_flags to authenticated;
drop policy if exists "Managers can read sandbox conversation flags" on public.sandbox_conversation_flags;
create policy "Managers can read sandbox conversation flags" on public.sandbox_conversation_flags for select to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin']::text[]));

create or replace function public.set_sandbox_conversation_followup(target_workspace uuid, target_conversation uuid, followup boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode='42501';
  end if;
  if followup is null or not exists (select 1 from public.sandbox_chat_messages m where m.workspace_id=target_workspace and m.conversation_id=target_conversation) then
    raise exception 'Conversation unavailable' using errcode='22023';
  end if;
  insert into public.sandbox_conversation_flags(workspace_id,conversation_id,needs_followup,updated_at)
    values(target_workspace,target_conversation,followup,now())
    on conflict(workspace_id,conversation_id) do update set needs_followup=excluded.needs_followup, updated_at=excluded.updated_at;
end;
$$;
revoke all on function public.set_sandbox_conversation_followup(uuid,uuid,boolean) from public, anon;
grant execute on function public.set_sandbox_conversation_followup(uuid,uuid,boolean) to authenticated;

create or replace function public.clear_sandbox_chat_conversation(target_workspace uuid, target_conversation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode='42501';
  end if;
  delete from public.sandbox_conversation_flags where workspace_id=target_workspace and conversation_id=target_conversation;
  delete from public.sandbox_chat_messages where workspace_id=target_workspace and conversation_id=target_conversation;
end;
$$;

