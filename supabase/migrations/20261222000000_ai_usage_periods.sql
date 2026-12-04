-- Sandbox foundation only. This table does not deduct credits or trigger charges.
create table public.ai_usage_periods (
  subscription_id text not null references public.billing_subscriptions(stripe_subscription_id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  units_used integer not null default 0 check (units_used >= 0),
  updated_at timestamptz not null default now(),
  primary key (subscription_id, period_start),
  constraint ai_usage_valid_period check (period_end > period_start)
);
alter table public.ai_usage_periods enable row level security;
revoke all on public.ai_usage_periods from public, anon, authenticated;
grant select on public.ai_usage_periods to authenticated;
create policy "Account owners can read their own usage" on public.ai_usage_periods
  for select to authenticated using (owner_id = (select auth.uid()));
grant select, insert, update on public.ai_usage_periods to service_role;

