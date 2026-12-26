-- Staged schema only. No direct client access is granted until live policies
-- and workspace access rules are reviewed and installed together.
create table if not exists public.hotel_daily_figures (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 figure_date date not null check(figure_date between date '2000-01-01' and date '2100-12-31'),
 occupied_rooms integer not null check(occupied_rooms>=0), total_rooms integer not null check(total_rooms between 1 and 100000),
 arrivals integer not null check(arrivals between 0 and 100000), departures integer check(departures between 0 and 100000),
 updated_at timestamptz not null default now(), primary key(workspace_id,figure_date), check(occupied_rooms<=total_rooms)
);
create table if not exists public.housekeeping_rooms (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 room text not null check(char_length(btrim(room)) between 1 and 40 and room=btrim(room)),
 status text not null check(status in ('needs_cleaning','in_progress','clean')),
 updated_at timestamptz not null default now(), occupancy_status text check(occupancy_status is null or occupancy_status in ('vacant','occupied')),
 primary key(workspace_id,room)
);
create table if not exists public.front_desk_movements (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 room text not null check(room=btrim(room) and char_length(room) between 1 and 40), movement_date date not null check(movement_date between date '2000-01-01' and date '2100-12-31'),
 movement_type text not null check(movement_type in ('arrival','departure')), status text not null default 'expected' check(status in ('expected','completed')),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists front_desk_workspace_date_idx on public.front_desk_movements(workspace_id,movement_date,created_at);
create table if not exists public.hotel_maintenance (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 200), room text check(room is null or char_length(btrim(room)) between 1 and 40),
 status text not null default 'open' check(status in ('open','in_progress','resolved')), created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists hotel_maintenance_workspace_created_idx on public.hotel_maintenance(workspace_id,created_at desc);
create table if not exists public.guest_feedback (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 feedback text not null check(char_length(btrim(feedback)) between 1 and 500), room text check(room is null or char_length(btrim(room)) between 1 and 40),
 status text not null default 'new' check(status in ('new','in_progress','resolved')), created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists guest_feedback_workspace_created_idx on public.guest_feedback(workspace_id,created_at desc);
create table if not exists public.hotel_review_settings (
 workspace_id uuid primary key references public.workspaces(id) on delete cascade,
 review_url text not null check(char_length(review_url) between 1 and 2048), updated_at timestamptz not null default now()
);
create table if not exists public.workspace_messages (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 sender_id uuid not null references auth.users(id), recipient_id uuid not null references auth.users(id),
 body text not null check(char_length(btrim(body)) between 1 and 1000), created_at timestamptz not null default now(), check(sender_id<>recipient_id)
);
create index if not exists workspace_messages_lookup_idx on public.workspace_messages(workspace_id,created_at desc);
create table if not exists public.task_assignments (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 task_type text not null check(task_type in ('request','housekeeping','maintenance')), task_key text not null check(char_length(task_key) between 1 and 40),
 assigned_to uuid not null, assigned_by uuid not null references auth.users(id), updated_at timestamptz not null default now(),
 due_at timestamptz check(due_at is null or (due_at>=timestamptz '2000-01-01 00:00:00+00' and due_at<timestamptz '2101-01-01 00:00:00+00')),
 primary key(workspace_id,task_type,task_key), foreign key(workspace_id,assigned_to) references public.workspace_members(workspace_id,user_id) on delete cascade
);
create table if not exists public.task_notifications (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 recipient_id uuid not null, task_type text not null check(task_type in ('request','housekeeping','maintenance')),
 task_key text not null check(char_length(task_key) between 1 and 40), created_at timestamptz not null default now(), read_at timestamptz,
 foreign key(workspace_id,recipient_id) references public.workspace_members(workspace_id,user_id) on delete cascade
);
create index if not exists task_notifications_recipient_idx on public.task_notifications(workspace_id,recipient_id,created_at desc);
alter table public.hotel_daily_figures enable row level security;
alter table public.housekeeping_rooms enable row level security;
alter table public.front_desk_movements enable row level security;
alter table public.hotel_maintenance enable row level security;
alter table public.guest_feedback enable row level security;
alter table public.hotel_review_settings enable row level security;
alter table public.workspace_messages enable row level security;
alter table public.task_assignments enable row level security;
alter table public.task_notifications enable row level security;
revoke all on public.hotel_daily_figures,public.housekeeping_rooms,public.front_desk_movements,public.hotel_maintenance,public.guest_feedback,public.hotel_review_settings,public.workspace_messages,public.task_assignments,public.task_notifications from public,anon,authenticated;
