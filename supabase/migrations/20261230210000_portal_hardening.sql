-- Correções da auditoria de 30/12/2026 (A-01 a A-04).
-- ANTES de aplicar: o site com a tela de segundo fator precisa estar no ar. Depois desta migração, a conta de
-- dono só funciona com o aplicativo autenticador cadastrado em /painel.

-- ---------------------------------------------------------------- A-02: acesso que pode ser retirado
-- A linha fica marcada em vez de apagada: assim a pessoa não volta sozinha por claim_client_access().
alter table public.portal_users add column revoked_at timestamptz;
alter table public.portal_users add constraint portal_users_owner_not_revoked
  check (role = 'client' or revoked_at is null);

-- ---------------------------------------------------------------- A-01: papel que vale na sessão atual
-- O dono só é dono com o segundo fator confirmado nesta sessão (aal2). Vale para senha e para redes sociais.
-- Todas as regras e funções passam por aqui. Acesso retirado ou cliente inativo: sem papel e sem cliente.
create or replace function public.portal_role() returns text
language sql stable security definer set search_path = ''
as $$
  select p.role from public.portal_users p
   where p.id = auth.uid()
     and case when p.role = 'owner' then coalesce(auth.jwt()->>'aal', '') = 'aal2'
              else public.portal_client_id() is not null end
$$;

create or replace function public.portal_client_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.client_id from public.portal_users p join public.clients c on c.id = p.client_id
   where p.id = auth.uid() and p.revoked_at is null and c.status = 'ativo'
$$;

-- A tela precisa saber que a conta é do dono para pedir o segundo fator: aqui (e só aqui) o papel é devolvido
-- sem exigir aal2. Saber o papel não dá acesso a nada.
create or replace function public.claim_client_access() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_email   text;
  v_clients uuid[];
begin
  if auth.uid() is null then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  if not exists (select 1 from public.portal_users p where p.id = auth.uid()) then
    select lower(u.email) into v_email from auth.users u
     where u.id = auth.uid() and u.email_confirmed_at is not null;
    select array_agg(c.id) into v_clients from public.clients c
     where c.status = 'ativo' and c.email <> '' and lower(c.email) = v_email;
    if cardinality(v_clients) = 1 then
      insert into public.portal_users (id, role, client_id) values (auth.uid(), 'client', v_clients[1])
      on conflict (id) do nothing;
    end if;
  end if;
  return (select p.role from public.portal_users p
           where p.id = auth.uid() and (p.role = 'owner' or public.portal_client_id() is not null));
end;
$$;

-- Ligar de novo, pelo dono, devolve o acesso.
create or replace function public.link_client_user(p_email text, p_client_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_role text;
begin
  if not public.is_portal_owner() then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, ''))) limit 1;
  if v_user is null then
    raise exception 'conta não encontrada: crie primeiro em Authentication → Users' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.clients c where c.id = p_client_id) then
    raise exception 'cliente não encontrado' using errcode = 'P0002';
  end if;
  select p.role into v_role from public.portal_users p where p.id = v_user;
  if v_role = 'owner' then
    raise exception 'esta conta é do dono' using errcode = '22023';
  end if;
  insert into public.portal_users (id, role, client_id) values (v_user, 'client', p_client_id)
  on conflict (id) do update set client_id = excluded.client_id, revoked_at = null;
end;
$$;

create function public.revoke_client_access(p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_portal_owner() then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  update public.portal_users set revoked_at = coalesce(revoked_at, now())
   where id = p_user_id and role = 'client';
  if not found then
    raise exception 'acesso não encontrado' using errcode = 'P0002';
  end if;
end;
$$;

create function public.list_client_accounts(p_client_id uuid)
returns table (user_id uuid, email text, linked_at timestamptz, revoked_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_portal_owner() then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.created_at, p.revoked_at
      from public.portal_users p join auth.users u on u.id = p.id
     where p.client_id = p_client_id and p.role = 'client'
     order by p.revoked_at nulls first, p.created_at;
end;
$$;

-- ---------------------------------------------------------------- A-03: fim do contrato
-- Cliente inativo perde o acesso inteiro (portal_role e portal_client_id acima); reativar devolve.
-- A data de saída é gravada pelo banco e serve para cumprir o prazo de 60 dias para apagar os dados.
alter table public.clients add column inactive_since timestamptz;
update public.clients set inactive_since = now() where status = 'inativo';

create function public.set_client_inactive_since() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'ativo' then
    new.inactive_since := null;
  elsif tg_op = 'UPDATE' and old.status = 'inativo' then
    new.inactive_since := old.inactive_since;
  else
    new.inactive_since := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.set_client_inactive_since() from public, anon, authenticated;
create trigger clients_inactive_since before insert or update on public.clients
  for each row execute function public.set_client_inactive_since();

-- ---------------------------------------------------------------- A-04: limite de mensagens sem brecha
-- A trava vem antes de tudo e é por cliente (ou por conta, no caso do dono): envios simultâneos entram em fila
-- e cada um conta os anteriores. Limites por hora: 60 por conta e 120 por cliente; o dono tem 600.
create or replace function public.post_message(p_ticket_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_role   text := public.portal_role();
  v_client uuid := public.portal_client_id();
  v_body   text := btrim(coalesce(p_body, ''));
  v_ticket public.tickets;
  v_mine   bigint;
  v_id     bigint;
begin
  if v_role is null then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 4000 then
    raise exception 'mensagem inválida' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('public.post_message'),
    pg_catalog.hashtext(coalesce(v_client, auth.uid())::text));

  select * into v_ticket from public.tickets t where t.id = p_ticket_id for update;
  -- Mesma resposta para "não existe" e "é de outro cliente": não revela chamados alheios.
  if not found or (v_role = 'client' and v_ticket.client_id is distinct from v_client) then
    raise exception 'chamado não encontrado' using errcode = '42501';
  end if;

  select count(*) into v_mine from public.ticket_messages m
   where m.author_id = auth.uid() and m.created_at > now() - interval '1 hour';
  if v_mine >= (case when v_role = 'owner' then 600 else 60 end)
     or (v_role = 'client' and (
       select count(*) from public.ticket_messages m join public.tickets t on t.id = m.ticket_id
        where t.client_id = v_client and m.author_role = 'client'
          and m.created_at > now() - interval '1 hour') >= 120) then
    raise exception 'limite de mensagens atingido' using errcode = '54000';
  end if;

  insert into public.ticket_messages (ticket_id, author_id, author_role, body)
  values (p_ticket_id, auth.uid(), v_role, v_body)
  returning id into v_id;
  -- Mensagem do cliente reabre o chamado; resposta do dono deixa o chamado aguardando o cliente.
  update public.tickets
     set status = case when v_role = 'client' then 'aberto' else 'aguardando_cliente' end,
         updated_at = now(),
         closed_at = null
   where id = p_ticket_id;
  return v_id;
end;
$$;
create index ticket_messages_author_time on public.ticket_messages (author_id, created_at);

create or replace function public.set_ticket_status(p_ticket_id uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_role   text := public.portal_role();
  v_ticket public.tickets;
begin
  if v_role is null then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('aberto', 'em_andamento', 'aguardando_cliente', 'resolvido') then
    raise exception 'situação inválida' using errcode = '22023';
  end if;
  select * into v_ticket from public.tickets t where t.id = p_ticket_id for update;
  if not found or (v_role = 'client' and v_ticket.client_id is distinct from public.portal_client_id()) then
    raise exception 'chamado não encontrado' using errcode = '42501';
  end if;
  -- O cliente só pode dar o chamado por resolvido; o resto é do dono.
  if v_role = 'client' and p_status <> 'resolvido' then
    raise exception 'ação não permitida' using errcode = '42501';
  end if;
  update public.tickets
     set status = p_status,
         updated_at = now(),
         closed_at = case when p_status = 'resolvido' then now() else null end
   where id = p_ticket_id;
end;
$$;

revoke all on function public.revoke_client_access(uuid), public.list_client_accounts(uuid)
  from public, anon;
grant execute on function public.revoke_client_access(uuid), public.list_client_accounts(uuid) to authenticated;
