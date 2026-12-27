-- Draft only. Apply after reviewing the live billing table and all consumers.
-- Uses invoker privileges and existing RLS; it cannot inspect another account.
create or replace function public.current_live_plan()
returns text
language sql stable security invoker
set search_path = ''
as $$
  select case s.stripe_price_id
    when 'price_1UptMPI663ycMe12miTU3gXa' then 'pro'
    when 'price_1UptQ3I663ycMe12FqRYCt1v' then 'premium'
    when 'price_1UptQnI663ycMe12fNaD3MtS' then 'hotel'
  end
  from public.billing_subscriptions s
  where s.user_id = (select auth.uid())
    and s.stripe_price_id in ('price_1UptMPI663ycMe12miTU3gXa','price_1UptQ3I663ycMe12FqRYCt1v','price_1UptQnI663ycMe12fNaD3MtS')
    and s.current_period_start <= now() and s.current_period_end > now()
    and (s.status = 'active' or (s.status = 'trialing' and s.trial_end > now()))
  order by case s.stripe_price_id when 'price_1UptQnI663ycMe12fNaD3MtS' then 3 when 'price_1UptQ3I663ycMe12FqRYCt1v' then 2 else 1 end desc
  limit 1
$$;
revoke all on function public.current_live_plan() from public, anon;
grant execute on function public.current_live_plan() to authenticated;
