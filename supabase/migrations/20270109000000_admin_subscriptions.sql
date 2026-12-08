-- Explicitly grant access through a database administrator; no user can grant themselves access.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;

create or replace function public.admin_test_subscriptions()
returns table (account_email text, plan_price_id text, subscription_status text,
  period_end timestamptz, trial_ends timestamptz, last_updated timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins a where a.user_id = auth.uid()) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query select u.email::text, s.stripe_price_id, s.status, s.current_period_end, s.trial_end, s.updated_at
    from public.billing_subscriptions s join auth.users u on u.id = s.user_id
    order by s.updated_at desc limit 200;
end;
$$;
revoke all on function public.admin_test_subscriptions() from public, anon;
grant execute on function public.admin_test_subscriptions() to authenticated;

