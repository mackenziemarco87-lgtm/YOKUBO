-- One Google review link per hotel. Only workspace managers can change it.
create table public.hotel_review_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  review_url text not null check (char_length(review_url) between 1 and 2048),
  updated_at timestamptz not null default now()
);
alter table public.hotel_review_settings enable row level security;
revoke all on public.hotel_review_settings from public, anon, authenticated;
grant select, insert, delete on public.hotel_review_settings to authenticated;
grant update (review_url, updated_at) on public.hotel_review_settings to authenticated;
create policy "Team can view review link" on public.hotel_review_settings for select to authenticated
  using (public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]));
create policy "Managers can add review link" on public.hotel_review_settings for insert to authenticated
  with check (public.has_workspace_role(workspace_id,array['owner','admin']::text[]));
create policy "Managers can change review link" on public.hotel_review_settings for update to authenticated
  using (public.has_workspace_role(workspace_id,array['owner','admin']::text[]))
  with check (public.has_workspace_role(workspace_id,array['owner','admin']::text[]));
create policy "Managers can remove review link" on public.hotel_review_settings for delete to authenticated
  using (public.has_workspace_role(workspace_id,array['owner','admin']::text[]));
create function public.save_google_review_link(target_workspace uuid, link text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.hotel_review_settings(workspace_id,review_url,updated_at)
  values (target_workspace,link,now())
  on conflict (workspace_id) do update set review_url=excluded.review_url, updated_at=excluded.updated_at;
$$;
revoke all on function public.save_google_review_link(uuid,text) from public, anon;
grant execute on function public.save_google_review_link(uuid,text) to authenticated;
