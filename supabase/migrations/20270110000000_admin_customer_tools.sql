-- Sandbox only: customer support data is available exclusively to platform admins.
create table if not exists public.admin_customer_notes (
  customer_id uuid primary key references auth.users(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 4000),
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id)
);
alter table public.admin_customer_notes enable row level security;
revoke all on public.admin_customer_notes from public, anon, authenticated;

create or replace function public.admin_test_customers()
returns table (customer_id uuid, email text, plan_price_id text, subscription_status text,
  period_end timestamptz, trial_ends timestamptz, updated_at timestamptz,
  credits_used integer, workspace_count bigint, agent_count bigint, team_count bigint, has_note boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins a where a.user_id = auth.uid()) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
  select u.id, u.email::text, s.stripe_price_id, s.status, s.current_period_end, s.trial_end, s.updated_at,
    usage.units_used,
    (select count(*) from public.workspaces w where w.created_by = u.id),
    (select count(*) from public.hotel_agents a join public.workspaces w on w.id = a.workspace_id where w.created_by = u.id),
    (select count(distinct m.user_id) from public.workspace_members m join public.workspaces w on w.id = m.workspace_id where w.created_by = u.id),
    exists (select 1 from public.admin_customer_notes n where n.customer_id = u.id and n.note <> '')
  from auth.users u
  left join lateral (select * from public.billing_subscriptions b where b.user_id = u.id order by b.updated_at desc, b.stripe_subscription_id desc limit 1) s on true
  left join public.ai_usage_periods usage on usage.subscription_id = s.stripe_subscription_id and usage.period_start = s.current_period_start
  order by coalesce(s.updated_at, u.created_at) desc, u.id limit 200;
end;
$$;

create or replace function public.admin_test_customer_detail(target_customer uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins a where a.user_id = auth.uid()) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  select jsonb_build_object('email', u.email, 'created_at', u.created_at,
    'note', coalesce((select n.note from public.admin_customer_notes n where n.customer_id = u.id), ''),
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('price_id', s.stripe_price_id, 'status', s.status,
      'period_end', s.current_period_end, 'trial_end', s.trial_end, 'updated_at', s.updated_at) order by s.updated_at desc)
      from public.billing_subscriptions s where s.user_id = u.id), '[]'::jsonb)) into result
  from auth.users u where u.id = target_customer;
  return result;
end;
$$;

create or replace function public.admin_save_test_customer_note(target_customer uuid, note_text text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.platform_admins a where a.user_id = auth.uid()) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if note_text is null or char_length(note_text) > 4000 then raise exception 'Invalid note'; end if;
  insert into public.admin_customer_notes(customer_id, note, updated_by) values (target_customer, note_text, auth.uid())
  on conflict (customer_id) do update set note = excluded.note, updated_at = now(), updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.admin_test_customers() from public, anon;
revoke all on function public.admin_test_customer_detail(uuid) from public, anon;
revoke all on function public.admin_save_test_customer_note(uuid, text) from public, anon;
grant execute on function public.admin_test_customers() to authenticated;
grant execute on function public.admin_test_customer_detail(uuid) to authenticated;
grant execute on function public.admin_save_test_customer_note(uuid, text) to authenticated;
