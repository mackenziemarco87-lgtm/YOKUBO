-- Staged schema only; no client table access or public chat is enabled here.
create table if not exists public.hotel_agents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  job text not null check (char_length(btrim(job)) between 1 and 120),
  instructions text not null check (char_length(btrim(instructions)) between 1 and 4000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  knowledge text not null default '' check (char_length(knowledge)<=12000),
  website_business_name text not null default 'Your business',
  website_greeting text not null default 'Hello! How can I help you today?',
  website_color text not null default '#087e83',
  website_origin text
);
create index if not exists hotel_agents_workspace_idx on public.hotel_agents(workspace_id);
alter table public.hotel_agents enable row level security;
revoke all on public.hotel_agents from public,anon,authenticated;
