-- Sandbox Hotel plan; apply only to the isolated test project.
create or replace function public.start_sandbox_free_trial(target_user uuid, stripe_customer text, checkout_session text, started_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare inserted text;
begin
  if target_user is null or stripe_customer is null or stripe_customer !~ '^cus_[A-Za-z0-9]+$' or checkout_session is null or checkout_session !~ '^cs_test_[A-Za-z0-9]+$' or started_at is null or started_at > now() + interval '5 minutes' then raise exception 'Invalid trial setup.' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_user::text, 418294));
  if exists (select 1 from public.billing_subscriptions where user_id=target_user and (stripe_price_id='sandbox_free_trial' or (status='active' and stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ')) or (status='trialing' and trial_end > now()))) then return false; end if;
  insert into public.billing_subscriptions(stripe_subscription_id,user_id,stripe_customer_id,stripe_price_id,status,trial_end,current_period_start,current_period_end,trial_checkout_session_id,updated_at)
    values('trial_' || target_user::text,target_user,stripe_customer,'sandbox_free_trial','trialing',started_at + interval '30 days',started_at,started_at + interval '30 days',checkout_session,now())
    on conflict(stripe_subscription_id) do nothing returning stripe_subscription_id into inserted;
  return inserted is not null;
end; $$;
revoke all on function public.start_sandbox_free_trial(uuid,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.start_sandbox_free_trial(uuid,text,text,timestamptz) to service_role;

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
  select case when stripe_price_id = 'sandbox_free_trial' and status = 'trialing' and trial_end > pg_catalog.now() then 2
    when status = 'trialing' and trial_end > pg_catalog.now() then 5
    when status = 'active' and stripe_price_id = 'price_1UgAJMBuFp984TxnNQJI9Jn7' then 7
    when status = 'active' and stripe_price_id = 'price_1UgAMGBuFp984TxniKRD3wxh' then 15
    when status = 'active' and stripe_price_id = 'price_1UjOQXBuFp984Txnyd7RKGKZ' then 3 end
    into workspace_limit from public.billing_subscriptions
    where user_id = current_user_id
      and stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ','sandbox_free_trial')
      and ((status = 'active' and stripe_price_id <> 'sandbox_free_trial') or (status = 'trialing' and trial_end > pg_catalog.now()))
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

create or replace function public.create_hotel_agent(target_workspace_id uuid, agent_name text, agent_job text, agent_instructions text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
  agent_limit integer;
  new_id uuid;
begin
  if actor is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  if not public.has_workspace_role(target_workspace_id, array['owner','admin']::text[]) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;
  if agent_name is null or char_length(btrim(agent_name)) not between 1 and 80
     or agent_job is null or char_length(btrim(agent_job)) not between 1 and 120
     or agent_instructions is null or char_length(btrim(agent_instructions)) not between 1 and 4000 then
    raise exception 'Invalid agent details.' using errcode = '22023';
  end if;
  select created_by into owner_id from public.workspaces where id = target_workspace_id;
  if owner_id is null then raise exception 'Workspace not found.' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 418294));
  select case when stripe_price_id = 'sandbox_free_trial' and status = 'trialing' and trial_end > pg_catalog.now() then 3
              when status = 'trialing' and trial_end > pg_catalog.now() then 5
              when status = 'active' and stripe_price_id = 'price_1UgAJMBuFp984TxnNQJI9Jn7' then 3
              when status = 'active' and stripe_price_id = 'price_1UgAMGBuFp984TxniKRD3wxh' then 5
              when status = 'active' and stripe_price_id = 'price_1UjOQXBuFp984Txnyd7RKGKZ' then 3 end
    into agent_limit from public.billing_subscriptions
    where user_id = owner_id
      and stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ','sandbox_free_trial')
      and ((status = 'active' and stripe_price_id <> 'sandbox_free_trial') or (status = 'trialing' and trial_end > pg_catalog.now()))
    order by updated_at desc limit 1;
  if agent_limit is null then raise exception 'An active sandbox trial or subscription is required.' using errcode = 'P0001'; end if;
  if (select count(*) from public.hotel_agents a join public.workspaces w on w.id = a.workspace_id where w.created_by = owner_id) >= agent_limit then
    raise exception 'Your agent limit has been reached.' using errcode = 'P0001';
  end if;
  insert into public.hotel_agents (workspace_id, name, job, instructions, created_by)
    values (target_workspace_id, btrim(agent_name), btrim(agent_job), btrim(agent_instructions), actor)
    returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_hotel_agent(uuid,text,text,text) from public, anon;
grant execute on function public.create_hotel_agent(uuid,text,text,text) to authenticated;

create or replace function public.reserve_agent_test(target_agent_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
  remaining integer;
begin
  if actor is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  select w.created_by into owner_id from public.hotel_agents a
    join public.workspaces w on w.id = a.workspace_id
    where a.id = target_agent_id and public.is_workspace_member(w.id);
  if owner_id is null then raise exception 'Agent not available.' using errcode = '42501'; end if;
  if not exists (select 1 from public.billing_subscriptions s where s.user_id=owner_id
    and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ','sandbox_free_trial')
    and ((s.status='active' and s.stripe_price_id <> 'sandbox_free_trial') or (s.status='trialing' and s.trial_end > pg_catalog.now()))) then
    raise exception 'Active test subscription required.' using errcode = '42501';
  end if;
  insert into public.agent_test_daily_usage(user_id,usage_day,attempts)
    values(actor,(pg_catalog.now() at time zone 'UTC')::date,1)
    on conflict(user_id,usage_day) do update set attempts=public.agent_test_daily_usage.attempts+1
      where public.agent_test_daily_usage.attempts < 10
    returning attempts into remaining;
  return remaining is not null;
end;
$$;
revoke all on function public.reserve_agent_test(uuid) from public, anon;
grant execute on function public.reserve_agent_test(uuid) to authenticated;

create or replace function public.reserve_website_chat_sandbox(target_public_id uuid, request_origin text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target_workspace uuid; reserved integer;
begin
  if request_origin is null then return false; end if;
  select a.workspace_id into target_workspace
    from public.website_chat_sandbox p
    join public.hotel_agents a on a.id = p.agent_id
    join public.workspaces w on w.id = a.workspace_id
    where p.public_id = target_public_id and p.enabled = true
      and a.website_origin = request_origin
      and exists (select 1 from public.billing_subscriptions s where s.user_id = w.created_by
        and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ','sandbox_free_trial')
        and ((s.status = 'active' and s.stripe_price_id <> 'sandbox_free_trial') or (s.status = 'trialing' and s.trial_end > pg_catalog.now())));
  if target_workspace is null then return false; end if;
  insert into public.website_chat_sandbox_usage(workspace_id, usage_day, attempts)
    values(target_workspace, (pg_catalog.now() at time zone 'UTC')::date, 1)
    on conflict(workspace_id, usage_day) do update set attempts = public.website_chat_sandbox_usage.attempts + 1
      where public.website_chat_sandbox_usage.attempts < 10
    returning attempts into reserved;
  return reserved is not null;
end;
$$;
revoke all on function public.reserve_website_chat_sandbox(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_website_chat_sandbox(uuid,text) to service_role;

create or replace function public.reserve_ai_answer_credit(target_agent uuid, request_uuid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare owner_uuid uuid; sub public.billing_subscriptions%rowtype; allowance integer; reserved_count integer;
begin
  if request_uuid is null then return 'invalid'; end if;
  select w.created_by into owner_uuid from public.hotel_agents a join public.workspaces w on w.id = a.workspace_id where a.id = target_agent;
  if owner_uuid is null then return 'unavailable'; end if;
  -- The owner lock serializes reservations across the owner's workspaces and plans.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text, 773501));
  select * into sub from public.billing_subscriptions s where s.user_id = owner_uuid
    and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ','sandbox_free_trial')
    and ((s.status = 'active' and s.stripe_price_id <> 'sandbox_free_trial') or (s.status = 'trialing' and s.trial_end > now()))
    order by s.updated_at desc, s.stripe_subscription_id desc limit 1;
  if not found then return 'unavailable'; end if;
  if sub.current_period_start is null or sub.current_period_end is null or sub.current_period_start > now() or sub.current_period_end <= now() then return 'period_unavailable'; end if;
  allowance := case when sub.stripe_price_id = 'sandbox_free_trial' then 200 when sub.status = 'trialing' then 500 when sub.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UjOQXBuFp984Txnyd7RKGKZ') then 1000 else 3000 end;
  if exists (select 1 from public.ai_credit_reservations r where r.request_id = request_uuid) then return 'duplicate'; end if;
  insert into public.ai_usage_periods(subscription_id,owner_id,period_start,period_end)
    values(sub.stripe_subscription_id,owner_uuid,sub.current_period_start,sub.current_period_end)
    on conflict(subscription_id,period_start) do update set period_end = excluded.period_end;
  delete from public.ai_credit_reservations r where r.subscription_id = sub.stripe_subscription_id and r.period_start = sub.current_period_start and r.status = 'pending' and r.created_at < now() - interval '2 minutes';
  select count(*) into reserved_count from public.ai_credit_reservations r where r.subscription_id = sub.stripe_subscription_id and r.period_start = sub.current_period_start and r.status = 'pending';
  if (select units_used from public.ai_usage_periods where subscription_id = sub.stripe_subscription_id and period_start = sub.current_period_start) + reserved_count >= allowance then return 'limit'; end if;
  insert into public.ai_credit_reservations(request_id,subscription_id,period_start,status) values(request_uuid,sub.stripe_subscription_id,sub.current_period_start,'pending');
  return 'reserved';
end;
$$;


revoke all on function public.reserve_ai_answer_credit(uuid,uuid) from public, anon, authenticated;
grant execute on function public.reserve_ai_answer_credit(uuid,uuid) to service_role;

-- Count unique members once across the owner's workspaces; pending email invitations reserve seats.
create or replace function public.sandbox_trial_team_count(target_owner uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (
    (select count(distinct m.user_id) from public.workspace_members m join public.workspaces w on w.id=m.workspace_id where w.created_by=target_owner)
    + (select count(distinct i.email) from public.workspace_invitations i join public.workspaces w on w.id=i.workspace_id
       where w.created_by=target_owner and i.status='pending' and not exists (
         select 1 from public.workspace_members m2 join public.workspaces w2 on w2.id=m2.workspace_id join auth.users u2 on u2.id=m2.user_id
         where w2.created_by=target_owner and lower(u2.email)=i.email))
  )::integer;
$$;
revoke all on function public.sandbox_trial_team_count(uuid) from public, anon, authenticated;

create or replace function public.invite_workspace_member(target_workspace uuid, target_email text, target_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare normalized_email text := lower(btrim(target_email)); owner_uuid uuid; current_price text; known_person boolean;
begin
  if auth.uid() is null or not public.has_workspace_role(target_workspace, array['owner','admin']::text[]) then raise exception 'Only owners and managers can invite teammates' using errcode='42501'; end if;
  if normalized_email is null or char_length(normalized_email) not between 3 and 254 or position('@' in normalized_email) <= 1 or target_role not in ('admin','member','maintenance','executive_housekeeper','reception') or target_role is null then raise exception 'Invalid invitation' using errcode='22023'; end if;
  select created_by into owner_uuid from public.workspaces where id=target_workspace;
  if owner_uuid is null then raise exception 'Workspace unavailable' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text,418294));
  select s.stripe_price_id into current_price from public.billing_subscriptions s where s.user_id=owner_uuid
    and s.stripe_price_id in ('sandbox_free_trial','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ')
    and ((s.status='active' and s.stripe_price_id<>'sandbox_free_trial') or (s.status='trialing' and s.trial_end>now()))
    order by s.updated_at desc, s.stripe_subscription_id desc limit 1;
  if current_price is null then raise exception 'An active sandbox trial or subscription is required.' using errcode='P0001'; end if;
  if exists (select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=normalized_email) then raise exception 'This person is already a member' using errcode='23505'; end if;
  if current_price in ('sandbox_free_trial','price_1UjOQXBuFp984Txnyd7RKGKZ') then
    select exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id join auth.users u on u.id=m.user_id where w.created_by=owner_uuid and lower(u.email)=normalized_email)
      or exists(select 1 from public.workspace_invitations i join public.workspaces w on w.id=i.workspace_id where w.created_by=owner_uuid and i.status='pending' and i.email=normalized_email) into known_person;
    if not known_person and public.sandbox_trial_team_count(owner_uuid)>=(case when current_price='sandbox_free_trial' then 5 else 32 end) then raise exception 'Your plan team limit has been reached.' using errcode='P0001'; end if;
  end if;
  insert into public.workspace_invitations(workspace_id,email,role,invited_by) values(target_workspace,normalized_email,target_role,auth.uid());
end;
$$;

create or replace function public.accept_workspace_invitation(invitation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite public.workspace_invitations%rowtype; owner_uuid uuid; current_price text; already_member boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to accept' using errcode='42501'; end if;
  select i.* into invite from public.workspace_invitations i join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email where i.id=invitation_id and i.status='pending' for update of i;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  select created_by into owner_uuid from public.workspaces where id=invite.workspace_id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text,418294));
  select s.stripe_price_id into current_price from public.billing_subscriptions s where s.user_id=owner_uuid
    and s.stripe_price_id in ('sandbox_free_trial','price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ')
    and ((s.status='active' and s.stripe_price_id<>'sandbox_free_trial') or (s.status='trialing' and s.trial_end>now()))
    order by s.updated_at desc, s.stripe_subscription_id desc limit 1;
  if current_price is null then raise exception 'An active sandbox trial or subscription is required.' using errcode='P0001'; end if;
  if current_price in ('sandbox_free_trial','price_1UjOQXBuFp984Txnyd7RKGKZ') then
    select exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id where w.created_by=owner_uuid and m.user_id=auth.uid()) into already_member;
    if not already_member and public.sandbox_trial_team_count(owner_uuid)>(case when current_price='sandbox_free_trial' then 5 else 32 end) then raise exception 'Your plan team limit has been reached.' using errcode='P0001'; end if;
  end if;
  insert into public.workspace_members(workspace_id,user_id,role) values(invite.workspace_id,auth.uid(),invite.role) on conflict(workspace_id,user_id) do nothing;
  update public.workspace_invitations set status='accepted' where id=invite.id;
  return invite.workspace_id;
end;
$$;

create or replace function public.sandbox_workspace_access(target_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = target_workspace and (
      not exists (select 1 from public.billing_subscriptions t where t.user_id=w.created_by and t.stripe_price_id='sandbox_free_trial' and t.trial_end <= now())
      or exists (select 1 from public.billing_subscriptions s where s.user_id=w.created_by and s.stripe_price_id in ('price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UgAMGBuFp984TxniKRD3wxh','price_1UjOQXBuFp984Txnyd7RKGKZ') and (s.status='active' or (s.status='trialing' and s.trial_end > now())))
    )
  );
$$;

