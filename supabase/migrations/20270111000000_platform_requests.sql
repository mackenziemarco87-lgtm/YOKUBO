-- Sandbox platform inbox. Customers can submit and view only their own requests.
create table if not exists public.platform_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('support','feedback','affiliate')),
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  status text not null default 'new' check (status in ('new','in_progress','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.platform_requests enable row level security;
revoke all on public.platform_requests from public, anon, authenticated;

create or replace function public.submit_platform_test_request(request_kind text, request_subject text, request_body text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if request_kind not in ('support','feedback','affiliate') or request_subject is null or char_length(btrim(request_subject)) not between 1 and 120 or request_body is null or char_length(btrim(request_body)) not between 1 and 4000 then raise exception 'Invalid request'; end if;
  if (select count(*) from public.platform_requests p where p.user_id = auth.uid() and p.created_at > now() - interval '1 hour') >= 10 then raise exception 'Request limit reached'; end if;
  insert into public.platform_requests(user_id,kind,subject,body) values (auth.uid(), request_kind, btrim(request_subject), btrim(request_body));
end;
$$;
create or replace function public.my_platform_test_requests(request_kind text)
returns table (id bigint, subject text, body text, status text, created_at timestamptz)
language sql security definer set search_path = '' as $$
  select p.id,p.subject,p.body,p.status,p.created_at from public.platform_requests p
  where p.user_id = auth.uid() and p.kind = request_kind order by p.created_at desc limit 50;
$$;
create or replace function public.admin_platform_test_requests()
returns table (id bigint, email text, kind text, subject text, body text, status text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins a where a.user_id=auth.uid()) then raise exception 'Access denied' using errcode = '42501'; end if;
  return query select p.id,u.email::text,p.kind,p.subject,p.body,p.status,p.created_at from public.platform_requests p join auth.users u on u.id=p.user_id order by p.created_at desc limit 200;
end;
$$;
create or replace function public.admin_update_platform_test_request(request_id bigint, request_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins a where a.user_id=auth.uid()) then raise exception 'Access denied' using errcode = '42501'; end if;
  if request_status not in ('new','in_progress','resolved') then raise exception 'Invalid status'; end if;
  update public.platform_requests set status=request_status, updated_at=now() where id=request_id;
  if not found then raise exception 'Request not found'; end if;
end;
$$;
revoke all on function public.submit_platform_test_request(text,text,text) from public,anon;
revoke all on function public.my_platform_test_requests(text) from public,anon;
revoke all on function public.admin_platform_test_requests() from public,anon;
revoke all on function public.admin_update_platform_test_request(bigint,text) from public,anon;
grant execute on function public.submit_platform_test_request(text,text,text) to authenticated;
grant execute on function public.my_platform_test_requests(text) to authenticated;
grant execute on function public.admin_platform_test_requests() to authenticated;
grant execute on function public.admin_update_platform_test_request(bigint,text) to authenticated;

-- Sandbox affiliate codes track signed-in accounts, not purchases or commissions.
create table if not exists public.affiliate_test_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text unique not null default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create table if not exists public.affiliate_test_referrals (
  referred_user_id uuid primary key references auth.users(id) on delete cascade,
  affiliate_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (referred_user_id <> affiliate_user_id)
);
alter table public.affiliate_test_codes enable row level security;
alter table public.affiliate_test_referrals enable row level security;
revoke all on public.affiliate_test_codes, public.affiliate_test_referrals from public, anon, authenticated;
create or replace function public.join_test_affiliates()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  insert into public.affiliate_test_codes(user_id) values(auth.uid()) on conflict(user_id) do nothing;
end;
$$;
create or replace function public.claim_test_referral(referral_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare affiliate uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  select c.user_id into affiliate from public.affiliate_test_codes c where c.code = lower(btrim(referral_code));
  if affiliate is null or affiliate = auth.uid() then raise exception 'Invalid referral code'; end if;
  insert into public.affiliate_test_referrals(referred_user_id, affiliate_user_id) values(auth.uid(), affiliate) on conflict(referred_user_id) do nothing;
  if not found then raise exception 'Referral already recorded'; end if;
end;
$$;
create or replace function public.my_test_affiliate_status()
returns table (code text, referrals bigint, referral_recorded boolean)
language sql security definer set search_path = '' as $$
  select (select c.code from public.affiliate_test_codes c where c.user_id=auth.uid()),
    (select count(*) from public.affiliate_test_referrals r where r.affiliate_user_id=auth.uid()),
    exists (select 1 from public.affiliate_test_referrals r where r.referred_user_id=auth.uid())
  where auth.uid() is not null;
$$;
revoke all on function public.join_test_affiliates() from public,anon;
revoke all on function public.claim_test_referral(text) from public,anon;
revoke all on function public.my_test_affiliate_status() from public,anon;
grant execute on function public.join_test_affiliates() to authenticated;
grant execute on function public.claim_test_referral(text) to authenticated;
grant execute on function public.my_test_affiliate_status() to authenticated;
