-- Private sandbox notes use the same manager access as the conversation flags.
alter table public.sandbox_conversation_flags add column if not exists internal_note text not null default '';

create or replace function public.set_sandbox_conversation_note(target_workspace uuid, target_conversation uuid, note_text text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode='42501';
  end if;
  if note_text is null or char_length(note_text) > 1000 or not exists (select 1 from public.sandbox_chat_messages m where m.workspace_id=target_workspace and m.conversation_id=target_conversation) then
    raise exception 'Invalid note or unavailable conversation' using errcode='22023';
  end if;
  insert into public.sandbox_conversation_flags(workspace_id,conversation_id,internal_note,updated_at)
    values(target_workspace,target_conversation,btrim(note_text),now())
    on conflict(workspace_id,conversation_id) do update set internal_note=excluded.internal_note, updated_at=excluded.updated_at;
end;
$$;
revoke all on function public.set_sandbox_conversation_note(uuid,uuid,text) from public, anon;
grant execute on function public.set_sandbox_conversation_note(uuid,uuid,text) to authenticated;

