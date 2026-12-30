-- Fase 4: verificação dos sites dos clientes. O Worker "arua-avisos" pega a lista, abre cada site e grava o
-- resultado, com a mesma chave dos avisos (private.check_notice_key). Clientes continuam só lendo site_checks.
create table private.site_state (
  site_id    uuid primary key references public.sites (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  fails      integer not null default 0,
  alerted    boolean not null default false
);
create table private.monitor_run (
  only_one boolean primary key default true check (only_one),
  last_run timestamptz not null
);
alter table private.site_state enable row level security;
alter table private.monitor_run enable row level security;
revoke all on private.site_state, private.monitor_run from public, anon, authenticated;

-- A fila de avisos passa a aceitar também queda e volta de site.
alter table private.owner_notices alter column ticket_id drop not null;
alter table private.owner_notices add column site_id uuid references public.sites (id) on delete cascade;
alter table private.owner_notices drop constraint owner_notices_kind_check;
alter table private.owner_notices add constraint owner_notices_kind_check check (
  (kind in ('novo', 'resposta') and ticket_id is not null and site_id is null)
  or (kind in ('queda', 'volta') and site_id is not null and ticket_id is null));

create or replace function public.claim_owner_notices(p_key text)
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
      returning n.id, n.kind, n.ticket_id, n.site_id
    )
    select taken.id, taken.kind, c.name, coalesce(t.subject, s.name || ' (' || s.url || ')'),
           case when taken.kind = 'queda' then 'urgente' else coalesce(t.priority, 'normal') end
      from taken
      left join public.tickets t on t.id = taken.ticket_id
      left join public.sites s on s.id = taken.site_id
      join public.clients c on c.id = coalesce(t.client_id, s.client_id)
     order by taken.id;
end;
$$;

-- Até 20 sites por rodada (limite de chamadas do plano gratuito do Worker), os há mais tempo sem verificar primeiro.
create function public.claim_site_checks(p_key text) returns table (site_id uuid, url text)
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_notice_key(p_key);
  insert into private.monitor_run (last_run) values (now())
  on conflict (only_one) do update set last_run = excluded.last_run;
  return query
    with due as (
      select s.id, s.url from public.sites s
        join public.clients c on c.id = s.client_id and c.status = 'ativo'
        left join private.site_state st on st.site_id = s.id
       where s.monitored and (st.claimed_at is null or st.claimed_at < now() - interval '4 minutes')
       order by st.claimed_at nulls first, s.created_at limit 20
    ), marked as (
      insert into private.site_state as st (site_id) select due.id from due
      on conflict on constraint site_state_pkey do update set claimed_at = now()
      returning st.site_id
    )
    select due.id, due.url from due join marked on marked.site_id = due.id;
end;
$$;

-- p_results: [{"site_id", "ok", "http_status", "latency_ms", "error"}]
create function public.record_site_checks(p_key text, p_results jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r       record;
  v_state private.site_state;
begin
  perform private.check_notice_key(p_key);
  if jsonb_typeof(p_results) is distinct from 'array' or jsonb_array_length(p_results) > 50 then
    raise exception 'resultado inválido' using errcode = '22023';
  end if;
  for r in
    select x.* from jsonb_to_recordset(p_results)
      as x(site_id uuid, ok boolean, http_status integer, latency_ms integer, error text)
      join public.sites s on s.id = x.site_id and s.monitored  -- apagado ou pausado no meio: ignora
     order by x.site_id
  loop
    insert into public.site_checks (site_id, ok, http_status, latency_ms, error)
    values (r.site_id, r.ok, r.http_status, r.latency_ms, left(r.error, 200));

    insert into private.site_state as st (site_id, fails) values (r.site_id, case when r.ok then 0 else 1 end)
    on conflict on constraint site_state_pkey
      do update set fails = case when r.ok then 0 else st.fails + 1 end
    returning st.* into v_state;

    -- Duas falhas seguidas: avisa uma vez. Quando voltar, avisa uma vez.
    if v_state.fails >= 2 and not v_state.alerted then
      insert into private.owner_notices (site_id, kind) values (r.site_id, 'queda');
      update private.site_state st set alerted = true where st.site_id = r.site_id;
    elsif r.ok and v_state.alerted then
      insert into private.owner_notices (site_id, kind) values (r.site_id, 'volta');
      update private.site_state st set alerted = false where st.site_id = r.site_id;
    end if;

    delete from public.site_checks c where c.site_id = r.site_id and c.checked_at < now() - interval '30 days';
  end loop;
end;
$$;

-- Para a rotina diária do GitHub perceber se o próprio verificador parou. Não revela nada além disso.
create function public.monitor_running() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.monitor_run m where m.last_run > now() - interval '1 hour') $$;

revoke all on function public.claim_site_checks(text), public.record_site_checks(text, jsonb),
  public.monitor_running() from public, authenticated;
grant execute on function public.claim_site_checks(text), public.record_site_checks(text, jsonb),
  public.monitor_running() to anon;
