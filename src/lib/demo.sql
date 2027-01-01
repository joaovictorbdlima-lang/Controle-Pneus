-- Imita, no Postgres local (demonstração e testes), o que o Supabase já traz pronto.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('app.usuario', true), ''), '00000000-0000-0000-0000-000000000001')::uuid
$$;
grant usage on schema auth to anon, authenticated;
