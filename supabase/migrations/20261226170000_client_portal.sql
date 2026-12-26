-- Área do cliente, fase 1: o banco.
-- Clientes, sites, verificações de disponibilidade, chamados de suporte e mensagens, com um dono (owner) e
-- clientes que só enxergam o que é deles.
--
-- Regras principais
--  * Quem não tem linha em portal_users não vê nem faz nada, mesmo com login válido.
--  * Cliente nunca vê outro cliente, as anotações internas nem escreve direto em nenhuma tabela.
--  * Chamados e mensagens só nascem pelas funções abaixo, que validam, limitam e registram quem escreveu.
--  * Mensagens não se editam nem se apagam.
--  * As contas de login são criadas pelo dono no painel do Supabase (Authentication → Users) e ligadas a um
--    cliente com link_client_user(). O primeiro dono é criado à mão, com SQL (ver docs/DEPLOYMENT.md).

-- ---------------------------------------------------------------- tabelas
create table public.clients (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  name         text not null check (char_length(name) between 1 and 120),
  contact_name text not null default '' check (char_length(contact_name) <= 120),
  email        text not null default '' check (char_length(email) <= 160),
  phone        text not null default '' check (char_length(phone) <= 30),
  plan         text not null default 'essencial'
                 check (plan in ('essencial', 'negocio-redes', 'profissional', 'outro')),
  status       text not null default 'ativo' check (status in ('ativo', 'inativo'))
);

-- Anotações internas do dono: tabela à parte para o cliente nunca receber esse texto.
create table public.client_notes (
  client_id  uuid primary key references public.clients (id) on delete cascade,
  notes      text not null default '' check (char_length(notes) <= 5000),
  updated_at timestamptz not null default now()
);

create table public.portal_users (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       text not null check (role in ('owner', 'client')),
  client_id  uuid references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((role = 'owner' and client_id is null) or (role = 'client' and client_id is not null))
);

create table public.sites (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  url        text not null check (url ~ '^https://[^[:space:]]+$' and char_length(url) <= 300),
  monitored  boolean not null default true,
  created_at timestamptz not null default now()
);
create index sites_client on public.sites (client_id);

create table public.site_checks (
  id          bigint generated always as identity primary key,
  site_id     uuid not null references public.sites (id) on delete cascade,
  checked_at  timestamptz not null default now(),
  ok          boolean not null,
  http_status integer check (http_status between 100 and 599),
  latency_ms  integer check (latency_ms >= 0),
  error       text check (char_length(error) <= 200)
);
create index site_checks_site_time on public.site_checks (site_id, checked_at desc);

create table public.tickets (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients (id) on delete cascade,
  site_id    uuid references public.sites (id) on delete set null,
  subject    text not null check (char_length(subject) between 1 and 150),
  status     text not null default 'aberto'
               check (status in ('aberto', 'em_andamento', 'aguardando_cliente', 'resolvido')),
  priority   text not null default 'normal' check (priority in ('normal', 'urgente')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at  timestamptz
);
create index tickets_client_updated on public.tickets (client_id, updated_at desc);
create index tickets_status_updated on public.tickets (status, updated_at desc);

create table public.ticket_messages (
  id          bigint generated always as identity primary key,
  ticket_id   uuid not null references public.tickets (id) on delete cascade,
  author_id   uuid references auth.users (id) on delete set null,
  author_role text not null check (author_role in ('owner', 'client')),
  body        text not null check (char_length(body) between 1 and 4000),
  created_at  timestamptz not null default now()
);
create index ticket_messages_ticket_time on public.ticket_messages (ticket_id, created_at);

-- ---------------------------------------------------------------- quem é quem
create function public.portal_role() returns text
language sql stable security definer set search_path = ''
as $$ select p.role from public.portal_users p where p.id = auth.uid() $$;

create function public.portal_client_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select p.client_id from public.portal_users p where p.id = auth.uid() $$;

create function public.is_portal_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.portal_role() = 'owner', false) $$;

-- ---------------------------------------------------------------- permissões (negado por padrão)
alter table public.clients         enable row level security;
alter table public.client_notes    enable row level security;
alter table public.portal_users    enable row level security;
alter table public.sites           enable row level security;
alter table public.site_checks     enable row level security;
alter table public.tickets         enable row level security;
alter table public.ticket_messages enable row level security;

revoke all on table public.clients, public.client_notes, public.portal_users, public.sites,
  public.site_checks, public.tickets, public.ticket_messages from anon, authenticated;

grant select on public.clients, public.client_notes, public.portal_users, public.sites,
  public.site_checks, public.tickets, public.ticket_messages to authenticated;
-- O dono escreve em clientes, anotações e sites (as regras abaixo barram todo o resto).
grant insert, update, delete on public.clients, public.client_notes, public.sites to authenticated;

create policy portal_users_read on public.portal_users for select to authenticated
  using (id = auth.uid() or public.is_portal_owner());

create policy clients_read on public.clients for select to authenticated
  using (public.is_portal_owner() or id = public.portal_client_id());
create policy clients_owner_write on public.clients for all to authenticated
  using (public.is_portal_owner()) with check (public.is_portal_owner());

create policy client_notes_owner on public.client_notes for all to authenticated
  using (public.is_portal_owner()) with check (public.is_portal_owner());

create policy sites_read on public.sites for select to authenticated
  using (public.is_portal_owner() or client_id = public.portal_client_id());
create policy sites_owner_write on public.sites for all to authenticated
  using (public.is_portal_owner()) with check (public.is_portal_owner());

create policy site_checks_read on public.site_checks for select to authenticated
  using (public.is_portal_owner() or exists (
    select 1 from public.sites s where s.id = site_id and s.client_id = public.portal_client_id()));

create policy tickets_read on public.tickets for select to authenticated
  using (public.is_portal_owner() or client_id = public.portal_client_id());

create policy ticket_messages_read on public.ticket_messages for select to authenticated
  using (public.is_portal_owner() or exists (
    select 1 from public.tickets t where t.id = ticket_id and t.client_id = public.portal_client_id()));

-- ---------------------------------------------------------------- chamados (única porta de escrita)
create function public.open_ticket(
  p_subject  text,
  p_body     text,
  p_site_id  uuid default null,
  p_priority text default 'normal'
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_client  uuid := public.portal_client_id();
  v_subject text := btrim(coalesce(p_subject, ''));
  v_body    text := btrim(coalesce(p_body, ''));
  v_ticket  uuid;
begin
  if public.portal_role() is distinct from 'client' then
    raise exception 'apenas clientes abrem chamados' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients c where c.id = v_client and c.status = 'ativo') then
    raise exception 'cadastro inativo' using errcode = '42501';
  end if;
  if char_length(v_subject) not between 1 and 150
     or char_length(v_body) not between 1 and 4000
     or p_priority not in ('normal', 'urgente') then
    raise exception 'dados do chamado inválidos' using errcode = '22023';
  end if;
  if p_site_id is not null and not exists (
       select 1 from public.sites s where s.id = p_site_id and s.client_id = v_client) then
    raise exception 'site inválido' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.open_ticket'));
  if (select count(*) from public.tickets t
       where t.client_id = v_client and t.created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.tickets t
       where t.client_id = v_client and t.created_at > now() - interval '1 day') >= 20 then
    raise exception 'limite de chamados atingido' using errcode = '54000';
  end if;

  insert into public.tickets (client_id, site_id, subject, priority, created_by)
  values (v_client, p_site_id, v_subject, p_priority, auth.uid())
  returning id into v_ticket;
  insert into public.ticket_messages (ticket_id, author_id, author_role, body)
  values (v_ticket, auth.uid(), 'client', v_body);
  return v_ticket;
end;
$$;

create function public.post_message(p_ticket_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_role   text := public.portal_role();
  v_body   text := btrim(coalesce(p_body, ''));
  v_ticket public.tickets;
  v_id     bigint;
begin
  if v_role is null then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  select * into v_ticket from public.tickets t where t.id = p_ticket_id for update;
  -- Mesma resposta para "não existe" e "é de outro cliente": não revela chamados alheios.
  if not found or (v_role = 'client' and v_ticket.client_id is distinct from public.portal_client_id()) then
    raise exception 'chamado não encontrado' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 4000 then
    raise exception 'mensagem inválida' using errcode = '22023';
  end if;
  if (select count(*) from public.ticket_messages m
       where m.author_id = auth.uid() and m.created_at > now() - interval '1 hour') >= 60 then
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

create function public.set_ticket_status(p_ticket_id uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_role   text := public.portal_role();
  v_ticket public.tickets;
begin
  if v_role is null then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  if p_status not in ('aberto', 'em_andamento', 'aguardando_cliente', 'resolvido') then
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

-- Liga uma conta de login (criada no painel do Supabase) a um cliente. Só o dono; nunca rebaixa um dono.
create function public.link_client_user(p_email text, p_client_id uuid) returns void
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
  on conflict (id) do update set client_id = excluded.client_id;
end;
$$;

revoke all on function public.portal_role(), public.portal_client_id(), public.is_portal_owner(),
  public.open_ticket(text, text, uuid, text), public.post_message(uuid, text),
  public.set_ticket_status(uuid, text), public.link_client_user(text, uuid) from public, anon;
grant execute on function public.portal_role(), public.portal_client_id(), public.is_portal_owner(),
  public.open_ticket(text, text, uuid, text), public.post_message(uuid, text),
  public.set_ticket_status(uuid, text), public.link_client_user(text, uuid) to authenticated;
