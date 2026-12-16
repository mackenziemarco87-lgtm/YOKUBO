-- Sandbox outbox. Worker and verified delivery webhooks must be connected before use.
create table if not exists public.deletion_test_notification_outbox (
  id bigint generated always as identity primary key,
  request_id bigint not null unique references public.deletion_test_requests(id),
  state text not null default 'pending' check (state in ('pending','sending','retry','accepted','delivered','failed','uncertain')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  lease_token uuid,
  lease_until timestamptz,
  provider_id text,
  provider_event_at timestamptz,
  last_http_status integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.deletion_test_notification_outbox enable row level security;
revoke all on public.deletion_test_notification_outbox from public, anon, authenticated;
create index if not exists deletion_test_outbox_due on public.deletion_test_notification_outbox(next_attempt_at) where state in ('pending','retry');
create table if not exists public.deletion_test_provider_events (
  event_id text primary key,
  provider_id text not null,
  event_type text not null check (event_type in ('email.delivered','email.bounced','email.failed','email.suppressed','email.delivery_delayed')),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.deletion_test_provider_events enable row level security;
revoke all on public.deletion_test_provider_events from public,anon,authenticated;

-- Insert the request and its notification in the same transaction.
create or replace function public.submit_deletion_queued_test_request() returns void
language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if exists (select 1 from public.deletion_test_requests where requester_id=auth.uid() and status in ('new','verification','review')) then raise exception 'Request already open'; end if;
  if (select count(*) from public.deletion_test_requests where requester_id=auth.uid() and created_at > now() - interval '1 hour') >= 3 then raise exception 'Request limit reached'; end if;
  insert into public.deletion_test_requests(requester_id) values(auth.uid()) returning id into new_id;
  insert into public.deletion_test_events(request_id,actor_id,status) values(new_id,auth.uid(),'new');
  insert into public.deletion_test_notification_outbox(request_id) values(new_id);
end $$;
revoke all on function public.submit_deletion_queued_test_request() from public,anon;
grant execute on function public.submit_deletion_queued_test_request() to authenticated;

-- Service-only lease prevents simultaneous workers from sending the same message.
create or replace function public.claim_deletion_test_notification()
returns table(id bigint, request_id bigint, lease_token uuid, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  -- Resend retains idempotency keys for 24 hours; do not retry an uncertain old send beyond that window.
  update public.deletion_test_notification_outbox o set state='uncertain', lease_token=null, lease_until=null, updated_at=now()
    where o.state in ('pending','retry','sending') and o.created_at <= now() - interval '23 hours';
  return query
  with next_item as (
    select o.id from public.deletion_test_notification_outbox o
    where ((o.state in ('pending','retry') and o.next_attempt_at <= now()) or (o.state = 'sending' and o.lease_until < now()))
      and o.created_at > now() - interval '23 hours'
    order by o.created_at for update skip locked limit 1
  )
  update public.deletion_test_notification_outbox o
    set state='sending', lease_token=gen_random_uuid(), lease_until=now()+interval '2 minutes', attempts=o.attempts+1, updated_at=now()
    from next_item n where o.id=n.id returning o.id,o.request_id,o.lease_token,o.attempts;
end $$;

create or replace function public.finish_deletion_test_notification(item_id bigint, token uuid, outcome text, provider_message_id text default null, http_status integer default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if outcome is null or outcome not in ('accepted','retry','failed','uncertain') then raise exception 'Invalid outcome'; end if;
  if outcome='accepted' and (provider_message_id is null or length(provider_message_id) not between 1 and 200) then raise exception 'Missing provider id'; end if;
  update public.deletion_test_notification_outbox o set state=outcome, provider_id=case when outcome='accepted' then provider_message_id else null end,
    last_http_status=http_status, next_attempt_at=now()+interval '5 minutes', lease_token=null, lease_until=null, updated_at=now()
    where o.id=item_id and o.state='sending' and o.lease_token=token and o.lease_until > now();
  if not found then return false; end if;
  if outcome='accepted' then
    update public.deletion_test_notification_outbox o set
      state=case when e.event_type='email.delivered' then 'delivered' when e.event_type='email.delivery_delayed' then 'accepted' else 'failed' end,
      provider_event_at=e.occurred_at, updated_at=now()
    from lateral (select event_type,occurred_at from public.deletion_test_provider_events where provider_id=provider_message_id order by occurred_at desc,event_id desc limit 1) e
    where o.id=item_id;
  end if;
  return true;
end $$;
revoke all on function public.claim_deletion_test_notification(), public.finish_deletion_test_notification(bigint,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.claim_deletion_test_notification(), public.finish_deletion_test_notification(bigint,uuid,text,text,integer) to service_role;

create or replace function public.admin_deletion_test_notification_status()
returns table(request_id bigint, state text, attempts integer, last_http_status integer, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.platform_admins where user_id=auth.uid()) then raise exception 'Access denied' using errcode='42501'; end if;
  return query select o.request_id,o.state,o.attempts,o.last_http_status,o.updated_at from public.deletion_test_notification_outbox o order by o.created_at desc limit 200;
end $$;
revoke all on function public.admin_deletion_test_notification_status() from public,anon;
grant execute on function public.admin_deletion_test_notification_status() to authenticated;

create or replace function public.record_deletion_test_delivery_event(event_id_input text, provider_id_input text, event_type_input text, event_time_input timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(event_id_input) not between 1 and 200 or length(provider_id_input) not between 1 and 200 or event_type_input not in ('email.delivered','email.bounced','email.failed','email.suppressed','email.delivery_delayed') or event_time_input is null then raise exception 'Invalid event'; end if;
  insert into public.deletion_test_provider_events(event_id,provider_id,event_type,occurred_at) values(event_id_input,provider_id_input,event_type_input,event_time_input) on conflict(event_id) do nothing;
  if not found then return; end if;
  update public.deletion_test_notification_outbox o set state=case when event_type_input='email.delivered' then 'delivered' when event_type_input='email.delivery_delayed' then 'accepted' else 'failed' end,
    provider_event_at=event_time_input,updated_at=now()
    where o.provider_id=provider_id_input and (o.provider_event_at is null or o.provider_event_at < event_time_input);
end $$;
revoke all on function public.record_deletion_test_delivery_event(text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.record_deletion_test_delivery_event(text,text,text,timestamptz) to service_role;
