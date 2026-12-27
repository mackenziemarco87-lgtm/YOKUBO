-- Draft only. A reservation never expires automatically: unknown Stripe outcomes
-- must be reconciled before another checkout can be opened for that account.
create table if not exists public.live_checkout_reservations (
  user_id uuid primary key references auth.users(id) on delete restrict,
  token uuid not null unique,
  session_id text unique,
  request_payload jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.live_checkout_reservations enable row level security;
revoke all on public.live_checkout_reservations from public,anon,authenticated;

create or replace function public.claim_live_checkout(p_user uuid,p_request jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare reservation uuid;
begin
  if p_user is null or p_request is null or pg_catalog.jsonb_typeof(p_request)<>'object' or pg_catalog.octet_length(p_request::text)>8192 then raise exception 'Invalid checkout request' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,418294));
  -- This exact price belongs to the old Stripe sandbox and was recorded in the
  -- production database during testing. It is not a live subscription. Unknown
  -- prices (including NULL) still block checkout until reconciled with Stripe.
  if exists(select 1 from public.billing_subscriptions where user_id=p_user and status in ('active','trialing','past_due','unpaid','incomplete','paused') and stripe_price_id is distinct from 'price_1UgAJMBuFp984TxnNQJI9Jn7') then return null; end if;
  insert into public.live_checkout_reservations(user_id,token,request_payload) values(p_user,pg_catalog.gen_random_uuid(),p_request)
  on conflict(user_id) do nothing returning token into reservation;
  return reservation;
end $$;
revoke all on function public.claim_live_checkout(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.claim_live_checkout(uuid,jsonb) to service_role;

create or replace function public.read_live_checkout_reservation(p_user uuid)
returns table(token uuid,session_id text,request_payload jsonb,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.token,r.session_id,r.request_payload,r.created_at from public.live_checkout_reservations r where r.user_id=p_user
$$;
revoke all on function public.read_live_checkout_reservation(uuid) from public,anon,authenticated;
grant execute on function public.read_live_checkout_reservation(uuid) to service_role;

create or replace function public.attach_live_checkout_session(p_user uuid,p_token uuid,p_session text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_token is null or p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'Invalid session' using errcode='22023'; end if;
  update public.live_checkout_reservations set session_id=p_session where user_id=p_user and token=p_token and (session_id is null or session_id=p_session);
  return found;
end $$;

-- Only called by a service after retrieving and verifying the Stripe session.
create or replace function public.release_expired_live_checkout(p_user uuid,p_token uuid,p_session text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_token is null or p_session is null then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,418294));
  if exists(select 1 from public.billing_subscriptions where user_id=p_user and status in ('active','trialing','past_due','unpaid','incomplete','paused') and stripe_price_id is distinct from 'price_1UgAJMBuFp984TxnNQJI9Jn7') then return false; end if;
  delete from public.live_checkout_reservations where user_id=p_user and token=p_token and session_id=p_session;
  return found;
end $$;
revoke all on function public.attach_live_checkout_session(uuid,uuid,text),public.release_expired_live_checkout(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.attach_live_checkout_session(uuid,uuid,text),public.release_expired_live_checkout(uuid,uuid,text) to service_role;
