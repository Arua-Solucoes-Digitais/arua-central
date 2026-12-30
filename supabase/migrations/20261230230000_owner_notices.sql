-- Fase 5: aviso ao dono quando um cliente abre ou responde um chamado.
-- O banco só guarda "há novidade no chamado X", sem o texto da mensagem. Um Worker com hora marcada busca a fila,
-- envia o e-mail e confirma; o que foi confirmado é apagado. Sem confirmação, volta para a fila em 10 minutos.
create schema if not exists private;
revoke all on schema private from public;

create table private.owner_notices (
  id         bigint generated always as identity primary key,
  ticket_id  uuid not null references public.tickets (id) on delete cascade,
  kind       text not null check (kind in ('novo', 'resposta')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
-- Várias mensagens seguidas no mesmo chamado viram um aviso só.
create unique index owner_notices_waiting on private.owner_notices (ticket_id) where claimed_at is null;

-- Chave exclusiva do Worker: aqui fica só o hash. Sem linha nesta tabela, ninguém lê a fila.
create table private.notice_key (
  only_one boolean primary key default true check (only_one),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$')
);
alter table private.owner_notices enable row level security;
alter table private.notice_key enable row level security;
revoke all on all tables in schema private from public, anon, authenticated;

create function private.queue_owner_notice() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into private.owner_notices (ticket_id, kind)
  values (new.ticket_id, case when exists (
      select 1 from public.ticket_messages m where m.ticket_id = new.ticket_id and m.id <> new.id
    ) then 'resposta' else 'novo' end)
  on conflict (ticket_id) where claimed_at is null do nothing;
  return null;
end;
$$;
revoke all on function private.queue_owner_notice() from public;
create trigger ticket_messages_owner_notice after insert on public.ticket_messages
  for each row when (new.author_role = 'client') execute function private.queue_owner_notice();

create function private.check_notice_key(p_key text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.notice_key k
     where k.key_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
  ) then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.check_notice_key(text) from public;

create function public.claim_owner_notices(p_key text)
returns table (id bigint, kind text, client text, subject text, priority text)
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_notice_key(p_key);
  return query
    with picked as (
      select n.id from private.owner_notices n
       where n.claimed_at is null or n.claimed_at < now() - interval '10 minutes'
       order by n.id limit 50
       for update skip locked
    ), taken as (
      update private.owner_notices n set claimed_at = now()
        from picked where n.id = picked.id
      returning n.id, n.kind, n.ticket_id
    )
    select taken.id, taken.kind, c.name, t.subject, t.priority
      from taken join public.tickets t on t.id = taken.ticket_id join public.clients c on c.id = t.client_id
     order by taken.id;
end;
$$;

create function public.confirm_owner_notices(p_key text, p_ids bigint[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_notice_key(p_key);
  delete from private.owner_notices n where n.id = any (p_ids) and n.claimed_at is not null;
end;
$$;

-- Abertas à chave pública do site de propósito: quem decide é a chave do Worker, conferida acima.
revoke all on function public.claim_owner_notices(text), public.confirm_owner_notices(text, bigint[])
  from public, authenticated;
grant execute on function public.claim_owner_notices(text), public.confirm_owner_notices(text, bigint[]) to anon;
