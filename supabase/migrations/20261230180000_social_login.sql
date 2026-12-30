-- Login com Google e Facebook na Área do cliente.
-- Só entra quem o dono cadastrou: o e-mail da conta precisa ser o de um cliente ativo. O gancho roda antes de
-- a conta nascer e recusa o resto, inclusive cadastro por senha. Precisa estar ligado em Authentication → Hooks
-- (supabase/config.jsonc) ANTES de abrir o cadastro (enable_signup).

create function public.hook_only_registered_clients(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_email    text := lower(btrim(coalesce(event->'user'->>'email', '')));
  v_provider text := coalesce(event->'user'->'app_metadata'->>'provider', '');
begin
  if v_email <> '' and v_provider in ('google', 'facebook')
     and exists (select 1 from public.clients c where c.status = 'ativo' and lower(c.email) = v_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'cadastro_nao_autorizado'));
end;
$$;
revoke all on function public.hook_only_registered_clients(jsonb) from public, anon, authenticated;
grant execute on function public.hook_only_registered_clients(jsonb) to supabase_auth_admin;

-- Liga a própria conta ao cliente com o mesmo e-mail. Só com e-mail confirmado e um único cliente ativo com ele;
-- nunca muda um vínculo que já existe (nem o do dono). Devolve o papel da conta, ou nulo se não houver acesso.
create function public.claim_client_access() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_email   text;
  v_clients uuid[];
begin
  if auth.uid() is null then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  if public.portal_role() is null then
    select lower(u.email) into v_email from auth.users u
     where u.id = auth.uid() and u.email_confirmed_at is not null;
    select array_agg(c.id) into v_clients from public.clients c
     where c.status = 'ativo' and c.email <> '' and lower(c.email) = v_email;
    if cardinality(v_clients) = 1 then
      insert into public.portal_users (id, role, client_id) values (auth.uid(), 'client', v_clients[1])
      on conflict (id) do nothing;
    end if;
  end if;
  return (select p.role from public.portal_users p where p.id = auth.uid());
end;
$$;
revoke all on function public.claim_client_access() from public, anon;
grant execute on function public.claim_client_access() to authenticated;
