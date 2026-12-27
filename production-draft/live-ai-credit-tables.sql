-- Staged production credit records. Client access remains closed until the
-- reviewed credit functions and owner-only usage policy are installed.
create table if not exists public.ai_usage_periods (
  subscription_id text not null references public.billing_subscriptions(stripe_subscription_id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  units_used integer not null default 0 check (units_used>=0),
  updated_at timestamptz not null default now(),
  primary key(subscription_id,period_start),
  constraint ai_usage_valid_period check(period_end>period_start)
);
alter table public.ai_usage_periods enable row level security;
revoke all on public.ai_usage_periods from public,anon,authenticated;

create table if not exists public.ai_credit_reservations (
  request_id uuid primary key,
  subscription_id text not null,
  period_start timestamptz not null,
  status text not null check(status in ('pending','completed')),
  created_at timestamptz not null default now(),
  foreign key(subscription_id,period_start) references public.ai_usage_periods(subscription_id,period_start) on delete cascade
);
alter table public.ai_credit_reservations enable row level security;
revoke all on public.ai_credit_reservations from public,anon,authenticated;
