-- Execute manually after reviewing. This migration changes write access for the
-- existing project table. Deploy the matching client after applying it.
begin;

alter table public.nolvya_projects
  add column if not exists version uuid not null default pg_catalog.gen_random_uuid();

-- Every update, including administrative updates, invalidates the old version.
create or replace function public.nolvya_project_version_trigger()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := pg_catalog.gen_random_uuid();
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

drop trigger if exists nolvya_project_version on public.nolvya_projects;
create trigger nolvya_project_version
  before update on public.nolvya_projects
  for each row execute function public.nolvya_project_version_trigger();

-- Clients may read through the existing RLS policies. All client writes must
-- pass through the compare-and-swap function below.
alter table public.nolvya_projects enable row level security;
alter table public.nolvya_entitlements enable row level security;
revoke all on table public.nolvya_projects from public, anon, authenticated;
grant select on table public.nolvya_projects to authenticated;
grant all on table public.nolvya_projects to service_role;

create or replace function public.nolvya_write_project(
  p_project_id text,
  p_project_data jsonb,
  p_expected_version uuid,
  p_delete boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  next_version uuid;
begin
  if caller is null or not exists (
    select 1 from public.nolvya_entitlements e
    where e.user_id = caller and e.cloud_storage_enabled is true
  ) then
    raise exception 'Cloud access is not enabled' using errcode = '42501';
  end if;
  if p_project_id is null or p_project_id !~ '^[A-Za-z0-9_-]{1,96}$'
     or p_project_id = any (array[
       '__proto__', 'constructor', 'prototype', '__defineGetter__',
       '__defineSetter__', '__lookupGetter__', '__lookupSetter__',
       'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable',
       'toLocaleString', 'toString', 'valueOf'
     ])
     or p_delete is null then
    raise exception 'Invalid project request' using errcode = '22023';
  end if;
  if p_delete then
    if p_expected_version is null then
      return pg_catalog.jsonb_build_object('ok', false);
    end if;
    delete from public.nolvya_projects
      where user_id = caller and project_id = p_project_id
        and version = p_expected_version;
    return pg_catalog.jsonb_build_object('ok', found);
  end if;
  if p_project_data is null or pg_catalog.jsonb_typeof(p_project_data) <> 'object'
     or coalesce(p_project_data ->> 'id', '') <> p_project_id then
    raise exception 'Invalid project data' using errcode = '22023';
  end if;
  if p_expected_version is null then
    insert into public.nolvya_projects (user_id, project_id, project_data)
      values (caller, p_project_id, p_project_data)
      on conflict (user_id, project_id) do nothing
      returning version into next_version;
  else
    update public.nolvya_projects set project_data = p_project_data
      where user_id = caller and project_id = p_project_id
        and version = p_expected_version
      returning version into next_version;
  end if;
  if not found then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'version', next_version);
end;
$$;

revoke all on function public.nolvya_write_project(text, jsonb, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.nolvya_write_project(text, jsonb, uuid, boolean)
  to authenticated;
revoke all on function public.nolvya_project_version_trigger()
  from public, anon, authenticated;

commit;
