-- Execute depois de sync-setup.sql no mesmo projeto Supabase.
create table if not exists public.nolvya_sync_incoming (
 id uuid primary key,
 session_id uuid not null references public.nolvya_sync_sessions(id) on delete cascade,
 path text not null,
 base_hash text not null,
 content_hash text not null,
 content text,
 status text not null default 'pending' check (status in ('pending','accepted','dismissed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists nolvya_sync_incoming_pending
 on public.nolvya_sync_incoming(session_id,path) where status='pending';
alter table public.nolvya_sync_incoming enable row level security;
revoke all on public.nolvya_sync_incoming from public, anon, authenticated;
grant select, insert, update, delete on public.nolvya_sync_incoming to service_role;
