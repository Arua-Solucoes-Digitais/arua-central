-- Comentários de clientes no site público (aruasolucoes.com.br).
-- Quem comenta envia por submit_comment(); o comentário nasce "pendente" e só aparece no site depois que o
-- responsável muda o status para "aprovado" (painel do Supabase → Table Editor → client_comments).
-- Ninguém lê nem grava a tabela pela API; o site só vê os aprovados, por list_approved_comments().

create table public.client_comments (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (char_length(name) between 1 and 100),
  company     text not null default '' check (char_length(company) <= 120),
  comment     text not null check (char_length(comment) between 10 and 600),
  -- Só se guarda com a autorização de publicar nome e comentário.
  consent     boolean not null check (consent),
  status      text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  reviewed_at timestamptz
);

comment on table public.client_comments is 'Comentários de clientes; só os aprovados aparecem no site.';

create index client_comments_status_created on public.client_comments (status, created_at desc);

alter table public.client_comments enable row level security;
revoke all on table public.client_comments from anon, authenticated;

create function public.submit_comment(
  p_name    text,
  p_company text default '',
  p_comment text default '',
  p_consent boolean default false,
  p_website text default ''  -- campo-armadilha: pessoas não veem, robôs preenchem
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_company text := btrim(coalesce(p_company, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
begin
  if coalesce(p_website, '') <> '' then
    return;  -- robô: responde como se tivesse dado certo
  end if;

  if p_consent is not true
     or char_length(v_name) not between 1 and 100
     or char_length(v_company) > 120
     or char_length(v_comment) not between 10 and 600 then
    raise exception 'dados do comentário inválidos' using errcode = '22023';
  end if;

  -- Um envio por vez, para os limites valerem mesmo com chamadas simultâneas.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.submit_comment'));

  if exists (select 1 from public.client_comments c
              where c.name = v_name and c.comment = v_comment
                and c.created_at > now() - interval '1 day') then
    return;  -- clique repetido
  end if;

  -- Limites gerais e fila de moderação. Se estourarem, nada é gravado e o site avisa para tentar depois.
  if (select count(*) from public.client_comments c where c.created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.client_comments c where c.created_at > now() - interval '1 day') >= 40
     or (select count(*) from public.client_comments c where c.status = 'pendente') >= 100 then
    raise exception 'limite de envios atingido' using errcode = '54000';
  end if;

  insert into public.client_comments (name, company, comment, consent)
  values (v_name, v_company, v_comment, true);
end;
$$;

create function public.list_approved_comments()
returns table (id uuid, name text, company text, comment text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.company, c.comment, c.created_at
    from public.client_comments c
   where c.status = 'aprovado'
   order by c.created_at desc
   limit 12
$$;

revoke all on function public.submit_comment(text, text, text, boolean, text) from public;
revoke all on function public.list_approved_comments() from public;
grant execute on function public.submit_comment(text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.list_approved_comments() to anon, authenticated;
