-- Formulários públicos protegidos e pedido de acesso à Área do cliente.
-- A partir daqui o navegador não chama mais submit_contact/submit_comment: tudo passa pela Edge Function
-- "public-forms", que confere o Turnstile e usa a chave secreta (papel service_role).
-- ANTES de aplicar: função publicada com TURNSTILE_SECRET. LOGO DEPOIS: o site novo no ar.

revoke all on function public.submit_contact(text, text, text, text, boolean, text) from anon, authenticated;
revoke all on function public.submit_comment(text, text, text, boolean, text) from anon, authenticated;
grant execute on function public.submit_contact(text, text, text, text, boolean, text) to service_role;
grant execute on function public.submit_comment(text, text, text, boolean, text) to service_role;

-- ---------------------------------------------------------------- limite por visitante
-- "visitor" é um código derivado do IP com chave secreta e data (nunca o IP). Apagado depois de 1 dia.
create table private.form_hits (
  visitor text not null check (visitor ~ '^[0-9a-f]{64}$'),
  form    text not null,
  at      timestamptz not null default now()
);
create index form_hits_visitor on private.form_hits (visitor, form, at);
alter table private.form_hits enable row level security;

create function public.form_allowed(p_form text, p_visitor text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_limit integer := case p_form when 'contact' then 5 when 'comment' then 3 when 'access' then 3
                                 when 'invite' then 20 when 'register' then 10 end;
begin
  if v_limit is null then
    raise exception 'formulário inválido' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('public.form_allowed'), pg_catalog.hashtext(p_visitor));
  if (select count(*) from private.form_hits h
       where h.visitor = p_visitor and h.form = p_form and h.at > now() - interval '1 hour') >= v_limit then
    return false;
  end if;
  insert into private.form_hits (visitor, form) values (p_visitor, p_form);
  return true;
end;
$$;

-- ---------------------------------------------------------------- pedido de acesso
create table public.access_requests (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 1 and 120),
  company     text not null check (char_length(company) between 1 and 120),
  email       text not null check (email = lower(email) and char_length(email) <= 160
                                   and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone       text not null check (phone ~ '^[0-9]{10,15}$'),
  consent     boolean not null check (consent),
  status      text not null default 'pendente'
                check (status in ('pendente', 'aprovado', 'recusado', 'concluido')),
  client_id   uuid references public.clients (id) on delete cascade,
  reviewed_at timestamptz
);
create index access_requests_status on public.access_requests (status, created_at desc);
-- Um pedido em aberto por e-mail.
create unique index access_requests_open_email on public.access_requests (email)
  where status in ('pendente', 'aprovado');
alter table public.access_requests enable row level security;
revoke all on public.access_requests from anon, authenticated;
grant select, delete on public.access_requests to authenticated;
create policy access_requests_owner_read on public.access_requests for select to authenticated
  using (public.is_portal_owner());
create policy access_requests_owner_delete on public.access_requests for delete to authenticated
  using (public.is_portal_owner());

-- O convite: só o hash do código. Uso único, 3 dias.
create table private.access_invites (
  request_id uuid primary key references public.access_requests (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '3 days'
);
alter table private.access_invites enable row level security;
revoke all on private.form_hits, private.access_invites from public, anon, authenticated;

create function private.sha256_hex(p_text text) returns text
language sql immutable set search_path = ''
as $$ select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_text, 'UTF8')), 'hex') $$;
revoke all on function private.sha256_hex(text) from public;

-- Responde igual para e-mail repetido: não revela quem já pediu ou já é cliente.
create function public.request_access(
  p_name text, p_company text, p_email text, p_phone text, p_consent boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  -- Sem quebras de linha: nome e empresa vão no assunto do e-mail de aviso.
  v_name    text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
  v_company text := btrim(regexp_replace(coalesce(p_company, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
  v_email   text := lower(btrim(coalesce(p_email, '')));
  v_phone   text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_id      uuid;
begin
  if p_consent is not true or char_length(v_name) not between 1 and 120
     or char_length(v_company) not between 1 and 120 or char_length(v_email) > 160
     or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or v_phone !~ '^[0-9]{10,15}$' then
    raise exception 'dados do pedido inválidos' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.request_access'));
  -- Convite vencido: o pedido volta para a fila do dono, com aviso novo.
  update public.access_requests a set status = 'pendente', reviewed_at = null
   where a.email = v_email and a.status = 'aprovado'
     and not exists (select 1 from private.access_invites i where i.request_id = a.id and i.expires_at > now())
  returning a.id into v_id;
  if found then
    insert into private.owner_notices (request_id, kind) values (v_id, 'pedido');
    return;
  end if;
  if exists (select 1 from public.access_requests a
              where a.email = v_email and a.status in ('pendente', 'aprovado')) then
    return;
  end if;
  if (select count(*) from public.access_requests a where a.created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.access_requests a where a.status = 'pendente') >= 100 then
    raise exception 'limite de pedidos atingido' using errcode = '54000';
  end if;
  insert into public.access_requests (name, company, email, phone, consent)
  values (v_name, v_company, v_email, v_phone, true) returning id into v_id;
  insert into private.owner_notices (request_id, kind) values (v_id, 'pedido');
end;
$$;

-- O dono aprova: cria o cliente (ou usa um que já existe) e recebe o código do convite, mostrado uma única vez.
-- Chamar de novo gera outro código e invalida o anterior.
create function public.approve_access_request(p_id uuid, p_client_id uuid default null) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_request public.access_requests;
  v_client  uuid;
  v_token   text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_portal_owner() then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  select * into v_request from public.access_requests a where a.id = p_id for update;
  if not found or v_request.status not in ('pendente', 'aprovado') then
    raise exception 'pedido não encontrado' using errcode = 'P0002';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_request.email) then
    raise exception 'este e-mail já tem conta' using errcode = '23505';
  end if;
  v_client := coalesce(p_client_id, v_request.client_id);
  if v_client is null then
    insert into public.clients (name, contact_name, email, phone, plan)
    values (v_request.company, v_request.name, v_request.email, v_request.phone, 'outro') returning id into v_client;
  elsif not exists (select 1 from public.clients c where c.id = v_client and c.status = 'ativo') then
    raise exception 'cliente não encontrado' using errcode = 'P0002';
  end if;
  update public.access_requests a set status = 'aprovado', client_id = v_client, reviewed_at = now() where a.id = p_id;
  insert into private.access_invites (request_id, token_hash) values (p_id, private.sha256_hex(v_token))
  on conflict (request_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
  return v_token;
end;
$$;

create function public.reject_access_request(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_portal_owner() then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  update public.access_requests a set status = 'recusado', reviewed_at = now()
   where a.id = p_id and a.status in ('pendente', 'aprovado');
  if not found then
    raise exception 'pedido não encontrado' using errcode = 'P0002';
  end if;
  delete from private.access_invites i where i.request_id = p_id;
end;
$$;

-- As duas abaixo são só da Edge Function. Recebem o hash: o código nunca chega ao banco na volta.
create function public.read_invite(p_token_hash text) returns table (email text, company text)
language sql stable security definer set search_path = ''
as $$
  select a.email, a.company from private.access_invites i
    join public.access_requests a on a.id = i.request_id and a.status = 'aprovado'
    join public.clients c on c.id = a.client_id and c.status = 'ativo'
   where i.token_hash = p_token_hash and i.expires_at > now()
$$;

-- Liga a conta recém-criada ao cliente e queima o convite. O e-mail da conta precisa ser o aprovado.
create function public.finish_invite(p_token_hash text, p_user_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_request public.access_requests;
begin
  delete from private.access_invites i
   using public.access_requests a, public.clients c, auth.users u
   where i.token_hash = p_token_hash and i.expires_at > now()
     and a.id = i.request_id and a.status = 'aprovado'
     and c.id = a.client_id and c.status = 'ativo'
     and u.id = p_user_id and lower(u.email) = a.email
  returning a.* into v_request;
  if not found then
    return false;
  end if;
  insert into public.portal_users (id, role, client_id) values (p_user_id, 'client', v_request.client_id);
  update public.access_requests a set status = 'concluido' where a.id = v_request.id;
  return true;
end;
$$;

-- ---------------------------------------------------------------- aviso ao dono e limpeza
alter table private.owner_notices add column request_id uuid references public.access_requests (id) on delete cascade;
alter table private.owner_notices drop constraint owner_notices_kind_check;
alter table private.owner_notices add constraint owner_notices_kind_check check (
  num_nonnulls(ticket_id, site_id, request_id) = 1
  and case when kind in ('novo', 'resposta') then ticket_id is not null
           when kind in ('queda', 'volta') then site_id is not null
           else kind = 'pedido' and request_id is not null end);

create or replace function public.claim_owner_notices(p_key text)
returns table (id bigint, kind text, client text, subject text, priority text)
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_notice_key(p_key);
  -- Roda a cada 5 minutos: aproveita para cumprir os prazos de guarda da Política de Privacidade.
  delete from private.form_hits h where h.at < now() - interval '1 day';
  delete from public.access_requests a where a.created_at < now() - interval '60 days';
  return query
    with picked as (
      select n.id from private.owner_notices n
       where n.claimed_at is null or n.claimed_at < now() - interval '10 minutes'
       order by n.id limit 50
       for update skip locked
    ), taken as (
      update private.owner_notices n set claimed_at = now()
        from picked where n.id = picked.id
      returning n.id, n.kind, n.ticket_id, n.site_id, n.request_id
    )
    select taken.id, taken.kind, coalesce(c.name, a.company),
           coalesce(t.subject, s.name || ' (' || s.url || ')', a.name),
           case when taken.kind = 'queda' then 'urgente' else coalesce(t.priority, 'normal') end
      from taken
      left join public.tickets t on t.id = taken.ticket_id
      left join public.sites s on s.id = taken.site_id
      left join public.access_requests a on a.id = taken.request_id
      left join public.clients c on c.id = coalesce(t.client_id, s.client_id)
     order by taken.id;
end;
$$;

revoke all on function public.form_allowed(text, text), public.request_access(text, text, text, text, boolean),
  public.read_invite(text), public.finish_invite(text, uuid), public.approve_access_request(uuid, uuid),
  public.reject_access_request(uuid) from public, anon, authenticated;
grant execute on function public.form_allowed(text, text), public.request_access(text, text, text, text, boolean),
  public.read_invite(text), public.finish_invite(text, uuid) to service_role;
grant execute on function public.approve_access_request(uuid, uuid), public.reject_access_request(uuid) to authenticated;
