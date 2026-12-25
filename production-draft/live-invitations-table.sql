-- Staged production schema. No client table access is granted; invitation
-- actions remain disabled until the reviewed live access functions are installed.
create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (email=lower(btrim(email)) and char_length(email) between 3 and 254 and position('@' in email)>1),
  role text not null check (role in ('admin','member','maintenance','executive_housekeeper','reception')),
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index if not exists workspace_invitations_pending_unique on public.workspace_invitations(workspace_id,email) where status='pending';
alter table public.workspace_invitations enable row level security;
revoke all on public.workspace_invitations from public,anon,authenticated;
