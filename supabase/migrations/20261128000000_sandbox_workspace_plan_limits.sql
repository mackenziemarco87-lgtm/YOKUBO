-- SANDBOX PREVIEW ONLY. Apply only to an isolated test database.
create or replace function public.create_workspace(workspace_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  workspace_limit integer;
  new_workspace_id uuid;
begin
  if current_user_id is null then raise exception 'You must sign in before creating a workspace.' using errcode = '42501'; end if;
  if workspace_name is null or char_length(btrim(workspace_name)) not between 1 and 120 then
    raise exception 'Workspace name must be between 1 and 120 characters.' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(current_user_id::text, 418294));
  select case when status = 'trialing' and trial_end > pg_catalog.now() then 5
    when status = 'active' and stripe_price_id = 'price_1UgAJMBuFp984TxnNQJI9Jn7' then 7
    when status = 'active' and stripe_price_id = 'price_1UgAMGBuFp984TxniKRD3wxh' then 15 end
    into workspace_limit from public.billing_subscriptions
    where user_id = current_user_id
      and stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh')
      and (status = 'active' or (status = 'trialing' and trial_end > pg_catalog.now()))
    order by updated_at desc limit 1;
  if workspace_limit is null then raise exception 'An active sandbox trial or subscription is required.' using errcode = 'P0001'; end if;
  if (select pg_catalog.count(*) from public.workspaces where created_by = current_user_id) >= workspace_limit then
    raise exception 'Your workspace limit has been reached.' using errcode = 'P0001';
  end if;
  insert into public.workspaces (name, created_by) values (btrim(workspace_name), current_user_id) returning id into new_workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (new_workspace_id, current_user_id, 'owner');
  return new_workspace_id;
end;
$$;
revoke all on function public.create_workspace(text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;

