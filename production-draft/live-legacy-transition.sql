-- Draft: apply together with live-workspace-access.sql, before access policies.
-- Preserve only memberships present at migration time. Once the owner has a
-- live Stripe price, legacy access is permanently retired for that owner.
create table public.live_legacy_memberships (
  workspace_id uuid not null,
  user_id uuid not null,
  primary key (workspace_id,user_id),
  foreign key (workspace_id,user_id) references public.workspace_members(workspace_id,user_id) on delete cascade
);
alter table public.live_legacy_memberships enable row level security;
revoke all on public.live_legacy_memberships from public,anon,authenticated;
insert into public.live_legacy_memberships(workspace_id,user_id)
  select workspace_id,user_id from public.workspace_members;

create table public.live_legacy_converted_owners (owner_id uuid primary key);
alter table public.live_legacy_converted_owners enable row level security;
revoke all on public.live_legacy_converted_owners from public,anon,authenticated;
insert into public.live_legacy_converted_owners(owner_id)
  select distinct user_id from public.billing_subscriptions
  where stripe_price_id in ('price_1UptMPI663ycMe12miTU3gXa','price_1UptQ3I663ycMe12FqRYCt1v','price_1UptQnI663ycMe12fNaD3MtS')
    and status in ('active','trialing')
  on conflict do nothing;

create function public.mark_live_legacy_converted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.stripe_price_id in ('price_1UptMPI663ycMe12miTU3gXa','price_1UptQ3I663ycMe12FqRYCt1v','price_1UptQnI663ycMe12fNaD3MtS') and new.status in ('active','trialing') then
    insert into public.live_legacy_converted_owners(owner_id) values(new.user_id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.mark_live_legacy_converted() from public,anon,authenticated;
create trigger mark_live_legacy_converted after insert or update of stripe_price_id,user_id,status
on public.billing_subscriptions for each row execute function public.mark_live_legacy_converted();

create function public.live_legacy_member(p_workspace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.live_legacy_memberships l
    join public.workspaces w on w.id=l.workspace_id
    join public.workspace_members m on m.workspace_id=l.workspace_id and m.user_id=l.user_id
    where l.workspace_id=p_workspace and l.user_id=auth.uid()
      and not exists(select 1 from public.live_legacy_converted_owners c where c.owner_id=w.created_by))
$$;
revoke all on function public.live_legacy_member(uuid) from public,anon,authenticated;

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.live_workspace_access(target_workspace_id) or public.live_legacy_member(target_workspace_id))
    and exists(select 1 from public.workspace_members m where m.workspace_id=target_workspace_id and m.user_id=auth.uid())
$$;
create or replace function public.has_workspace_role(target_workspace_id uuid,allowed_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.live_workspace_access(target_workspace_id) or public.live_legacy_member(target_workspace_id))
    and exists(select 1 from public.workspace_members m where m.workspace_id=target_workspace_id and m.user_id=auth.uid()
      and (m.role=any(allowed_roles) or (m.role in ('executive_housekeeper','reception') and 'admin'=any(allowed_roles))))
$$;
create or replace function public.list_my_live_workspaces()
returns table (id uuid,name text,created_at timestamptz,role text,access_allowed boolean)
language sql stable security definer set search_path = '' as $$
  select w.id,w.name,w.created_at,m.role,(public.live_workspace_access(w.id) or public.live_legacy_member(w.id))
  from public.workspace_members m join public.workspaces w on w.id=m.workspace_id
  where m.user_id=auth.uid() order by w.created_at
$$;
