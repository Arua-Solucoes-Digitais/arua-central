-- Ambiente parecido com o do Supabase para os testes locais: papéis, schema auth e privilégios padrão generosos
-- (o que as migrações precisam desfazer). Nunca rode isto num banco de verdade.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select jsonb_build_object('sub', current_setting('request.jwt.claim.sub', true),
                               'aal', nullif(current_setting('request.jwt.claim.aal', true), '')) $$;
grant usage on schema auth, public to anon, authenticated, service_role, supabase_auth_admin;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
grant select on auth.users to service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
