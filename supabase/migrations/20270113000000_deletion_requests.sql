-- Sandbox request tracking only. This does not delete accounts or cancel billing.
create table if not exists public.deletion_test_requests (
  id bigint generated always as identity primary key,
  requester_id uuid references auth.users(id) on delete set null,
  status text not null default 'new' check (status in ('new','verification','review','completed','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.deletion_test_events (
  id bigint generated always as identity primary key,
  request_id bigint not null references public.deletion_test_requests(id),
  actor_id uuid references auth.users(id) on delete set null,
  status text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists deletion_test_requests_one_open_per_user
  on public.deletion_test_requests(requester_id)
  where requester_id is not null and status in ('new','verification','review');
alter table public.deletion_test_requests enable row level security;
alter table public.deletion_test_events enable row level security;
revoke all on public.deletion_test_requests, public.deletion_test_events from public, anon, authenticated;

create or replace function public.submit_deletion_test_request() returns void
language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if exists (select 1 from public.deletion_test_requests where requester_id=auth.uid() and status in ('new','verification','review')) then raise exception 'Request already open'; end if;
  if (select count(*) from public.deletion_test_requests where requester_id=auth.uid() and created_at > now() - interval '1 hour') >= 3 then raise exception 'Request limit reached'; end if;
  insert into public.deletion_test_requests(requester_id) values(auth.uid()) returning id into new_id;
  insert into public.deletion_test_events(request_id,actor_id,status) values(new_id,auth.uid(),'new');
end $$;

create or replace function public.admin_deletion_test_requests()
returns table(id bigint, email text, status text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.platform_admins where user_id=auth.uid()) then raise exception 'Access denied' using errcode='42501'; end if;
  return query select r.id,u.email::text,r.status,r.created_at from public.deletion_test_requests r left join auth.users u on u.id=r.requester_id order by r.created_at desc limit 200;
end $$;

create or replace function public.admin_update_deletion_test_request(request_id bigint, request_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.platform_admins where user_id=auth.uid()) then raise exception 'Access denied' using errcode='42501'; end if;
  if request_status is null or request_status not in ('new','verification','review','completed','closed') then raise exception 'Invalid status'; end if;
  update public.deletion_test_requests set status=request_status,updated_at=now() where id=request_id;
  if not found then raise exception 'Request not found'; end if;
  insert into public.deletion_test_events(request_id,actor_id,status) values(request_id,auth.uid(),request_status);
end $$;
revoke all on function public.submit_deletion_test_request(), public.admin_deletion_test_requests(), public.admin_update_deletion_test_request(bigint,text) from public,anon;
grant execute on function public.submit_deletion_test_request(), public.admin_deletion_test_requests(), public.admin_update_deletion_test_request(bigint,text) to authenticated;
