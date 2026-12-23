-- Execute no SQL Editor após schema.sql. Não altera projetos existentes.
create table if not exists public.nolvya_ai_usage (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 used integer not null check (used > 0),
 primary key (user_id, day)
);
alter table public.nolvya_ai_usage enable row level security;
revoke all on public.nolvya_ai_usage from public, anon, authenticated;
create or replace function public.nolvya_consume_ai() returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
 if auth.uid() is null then return false; end if;
 insert into public.nolvya_ai_usage as q(user_id,day,used)
 values (auth.uid(), (now() at time zone 'UTC')::date, 1)
 on conflict (user_id,day) do update set used = q.used + 1
 where q.used < 10 returning used into n;
 return n is not null;
end;
$$;
revoke all on function public.nolvya_consume_ai() from public, anon;
grant execute on function public.nolvya_consume_ai() to authenticated;

create table if not exists public.nolvya_publications (
 user_id uuid not null references auth.users(id) on delete cascade,
 project_id text not null check (project_id ~ '^[A-Za-z0-9_-]{1,96}$'),
 slug text not null unique default replace(gen_random_uuid()::text,'-',''),
 html text not null check (octet_length(html) <= 1048576),
 updated_at timestamptz not null default now(),
 primary key (user_id,project_id)
);
alter table public.nolvya_publications enable row level security;
revoke all on public.nolvya_publications from public, anon, authenticated;
create or replace function public.nolvya_publish(p_id text,p_html text) returns text
language plpgsql security definer set search_path = '' as $$
declare result text;
begin
 if auth.uid() is null or not exists (
  select 1 from public.nolvya_entitlements e where e.user_id=auth.uid() and e.cloud_storage_enabled
 ) then raise exception 'Plano sem publicação'; end if;
 if p_id is null or p_id !~ '^[A-Za-z0-9_-]{1,96}$' or p_html is null or octet_length(p_html)>1048576 then
  raise exception 'Projeto inválido';
 end if;
 insert into public.nolvya_publications(user_id,project_id,html) values(auth.uid(),p_id,p_html)
 on conflict(user_id,project_id) do update set html=excluded.html,updated_at=now()
 returning slug into result;
 return result;
end;
$$;
create or replace function public.nolvya_unpublish(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then return false; end if;
 delete from public.nolvya_publications where user_id=auth.uid() and project_id=p_id;
 return found;
end;
$$;
create or replace function public.nolvya_read_public(p_slug text) returns text
language sql stable security definer set search_path = '' as $$
 select html from public.nolvya_publications where slug=p_slug and p_slug ~ '^[a-f0-9]{32}$' limit 1
$$;
revoke all on function public.nolvya_publish(text,text), public.nolvya_unpublish(text), public.nolvya_read_public(text) from public;
grant execute on function public.nolvya_publish(text,text), public.nolvya_unpublish(text) to authenticated;
grant execute on function public.nolvya_read_public(text) to anon, authenticated;

create or replace function public.nolvya_publication_status(p_id text) returns text
language sql stable security definer set search_path = '' as $$
 select slug from public.nolvya_publications where user_id=auth.uid() and project_id=p_id limit 1
$$;
revoke all on function public.nolvya_publication_status(text) from public, anon;
grant execute on function public.nolvya_publication_status(text) to authenticated;
