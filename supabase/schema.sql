-- Nolvya One cloud storage. Free accounts keep browser-local projects.
create table if not exists public.nolvya_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cloud_storage_enabled boolean not null default false,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  updated_at timestamptz not null default now()
);
create table if not exists public.nolvya_projects (
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id text not null check (project_id ~ '^[A-Za-z0-9_-]{1,96}$'),
  project_data jsonb not null check (jsonb_typeof(project_data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
create index if not exists nolvya_projects_user_updated_idx
  on public.nolvya_projects (user_id, updated_at desc);
alter table public.nolvya_entitlements enable row level security;
alter table public.nolvya_projects enable row level security;
revoke all on table public.nolvya_entitlements from anon, authenticated;
revoke all on table public.nolvya_projects from anon, authenticated;
grant select on table public.nolvya_entitlements to authenticated;
grant select, insert, update, delete on table public.nolvya_projects to authenticated;
grant all on table public.nolvya_entitlements, public.nolvya_projects to service_role;
create policy nolvya_entitlements_select_own on public.nolvya_entitlements
  for select to authenticated using ((select auth.uid()) = user_id);
create policy nolvya_projects_select_entitled on public.nolvya_projects
  for select to authenticated using (
    (select auth.uid()) = user_id and exists (
      select 1 from public.nolvya_entitlements e
      where e.user_id = (select auth.uid()) and e.cloud_storage_enabled is true
    )
  );
create policy nolvya_projects_insert_entitled on public.nolvya_projects
  for insert to authenticated with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.nolvya_entitlements e
      where e.user_id = (select auth.uid()) and e.cloud_storage_enabled is true
    )
  );
create policy nolvya_projects_update_entitled on public.nolvya_projects
  for update to authenticated using (
    (select auth.uid()) = user_id and exists (
      select 1 from public.nolvya_entitlements e
      where e.user_id = (select auth.uid()) and e.cloud_storage_enabled is true
    )
  ) with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.nolvya_entitlements e
      where e.user_id = (select auth.uid()) and e.cloud_storage_enabled is true
    )
  );
create policy nolvya_projects_delete_entitled on public.nolvya_projects
  for delete to authenticated using (
    (select auth.uid()) = user_id and exists (
      select 1 from public.nolvya_entitlements e
      where e.user_id = (select auth.uid()) and e.cloud_storage_enabled is true
    )
  );