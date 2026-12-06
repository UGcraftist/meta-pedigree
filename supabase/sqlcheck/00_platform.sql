-- 00_platform.sql — the smallest Supabase-shaped baseline PGlite needs.
--
-- This is a model of the platform, not a platform proof.  It creates the
-- roles, the `auth` stubs used by the migrations, and the same-role default
-- privileges that Supabase grants for new objects in `public`.  pg_trgm is
-- loaded as a real PGlite contrib extension by replay.mjs; 0011 creates it in
-- `extensions`, exactly as the migration does on the platform.
--
-- The replay role is the current PGlite user (`postgres`); the default
-- privileges must be issued FOR that role, otherwise new objects would not
-- receive the grants the migrations are written against.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema if not exists auth;

create table auth.users (
  id uuid primary key,
  email text,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function auth.jwt() returns jsonb
language sql stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;

create or replace function auth.uid() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create or replace function auth.role() returns text
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.role', true), '')
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on functions to anon, authenticated, service_role;
