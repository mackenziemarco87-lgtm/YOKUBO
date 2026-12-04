-- Sandbox only: record Stripe's billing period for future usage allowances.
alter table public.billing_subscriptions add column if not exists current_period_start timestamptz;
alter table public.billing_subscriptions add column if not exists current_period_end timestamptz;

