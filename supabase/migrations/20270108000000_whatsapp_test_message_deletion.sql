-- A workspace owner or administrator may remove one WhatsApp test message.
create or replace function public.delete_whatsapp_test_message(target_workspace uuid, target_message bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied' using errcode = '42501';
  end if;
  delete from public.whatsapp_test_messages where workspace_id = target_workspace and id = target_message;
end;
$$;
revoke all on function public.delete_whatsapp_test_message(uuid,bigint) from public, anon;
grant execute on function public.delete_whatsapp_test_message(uuid,bigint) to authenticated;

