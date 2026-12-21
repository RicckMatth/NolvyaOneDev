-- Execute no SQL Editor do projeto Supabase do Nolvya One.
-- O acesso às tabelas é exclusivo do servidor com service_role.
create table if not exists public.nolvya_sync_sessions (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 repo text not null,
 branch text not null,
 base_sha text not null,
 codespace_name text not null,
 token_hash text not null unique,
 expires_at timestamptz not null,
 last_seen_at timestamptz,
 revoked_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.nolvya_sync_batches (
 id uuid primary key,
 session_id uuid not null references public.nolvya_sync_sessions(id) on delete cascade,
 status text not null check (status in ('pending','processing','applied','conflict','revoked')),
 payload jsonb,
 results jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists nolvya_sync_one_active
 on public.nolvya_sync_batches(session_id) where status in ('pending','processing');
create index if not exists nolvya_sync_session_owner on public.nolvya_sync_sessions(owner_id);
create index if not exists nolvya_sync_batch_session on public.nolvya_sync_batches(session_id,created_at desc);
alter table public.nolvya_sync_sessions enable row level security;
alter table public.nolvya_sync_batches enable row level security;
revoke all on public.nolvya_sync_sessions, public.nolvya_sync_batches from public, anon, authenticated;
grant select, insert, update, delete on public.nolvya_sync_sessions, public.nolvya_sync_batches to service_role;

-- Limpeza opcional, executada pelo administrador ou agendador confiável.
create or replace function public.nolvya_sync_prune() returns bigint
language sql security invoker set search_path = '' as $$
 with removed as (
  delete from public.nolvya_sync_sessions
  where expires_at < now() - interval '24 hours'
     or revoked_at < now() - interval '24 hours'
  returning id
 ) select count(*) from removed;
$$;
revoke all on function public.nolvya_sync_prune() from public, anon, authenticated;
grant execute on function public.nolvya_sync_prune() to service_role;
