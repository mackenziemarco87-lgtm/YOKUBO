-- Private, test-only WhatsApp ingestion. Only the service role may route events.
create unique index if not exists hotel_agents_id_workspace_unique on public.hotel_agents(id, workspace_id);
create table if not exists public.whatsapp_test_connections (
  phone_number_id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  agent_id uuid not null,
  enabled boolean not null default false,
  foreign key (agent_id, workspace_id) references public.hotel_agents(id, workspace_id) on delete cascade
);
create table if not exists public.whatsapp_test_messages (
  id bigint generated always as identity primary key,
  meta_message_id text not null unique,
  phone_number_id text not null references public.whatsapp_test_connections(phone_number_id),
  workspace_id uuid not null,
  agent_id uuid not null,
  sender text not null,
  content text not null,
  direction text not null default 'incoming' check (direction in ('incoming', 'outgoing')),
  received_at timestamptz not null default now()
);
alter table public.whatsapp_test_connections enable row level security;
alter table public.whatsapp_test_messages enable row level security;
revoke all on public.whatsapp_test_connections, public.whatsapp_test_messages from public, anon, authenticated;
grant select on public.whatsapp_test_connections to service_role;
grant select, insert on public.whatsapp_test_messages to service_role;
grant usage, select on sequence public.whatsapp_test_messages_id_seq to service_role;
grant select on public.whatsapp_test_messages to authenticated;
create policy "Managers can read WhatsApp test messages" on public.whatsapp_test_messages
  for select to authenticated using (public.has_workspace_role(workspace_id, array['owner','admin']::text[]));

