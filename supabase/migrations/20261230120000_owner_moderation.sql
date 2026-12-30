-- Fase 2 da Área do cliente: o dono modera comentários e acompanha os contatos pelo próprio painel.
-- O dono lê, muda só a situação (status) e pode apagar (pedido de exclusão, LGPD). Ninguém mais tem acesso:
-- visitantes continuam só com submit_comment, list_approved_comments e submit_contact.
-- O texto enviado pelas pessoas não pode ser alterado por ninguém pela API.

-- ---------------------------------------------------------------- comentários
grant select, delete on public.client_comments to authenticated;
grant update (status) on public.client_comments to authenticated;

create policy client_comments_owner_read on public.client_comments for select to authenticated
  using (public.is_portal_owner());
create policy client_comments_owner_update on public.client_comments for update to authenticated
  using (public.is_portal_owner()) with check (public.is_portal_owner());
create policy client_comments_owner_delete on public.client_comments for delete to authenticated
  using (public.is_portal_owner());

-- reviewed_at registra quando a situação mudou, sem depender de quem chama.
create function public.touch_comment_review() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.touch_comment_review() from public, anon, authenticated;

create trigger client_comments_review before update on public.client_comments
  for each row execute function public.touch_comment_review();

-- ---------------------------------------------------------------- contatos do site
grant select, delete on public.contact_requests to authenticated;
grant update (status) on public.contact_requests to authenticated;

create policy contact_requests_owner_read on public.contact_requests for select to authenticated
  using (public.is_portal_owner());
create policy contact_requests_owner_update on public.contact_requests for update to authenticated
  using (public.is_portal_owner()) with check (public.is_portal_owner());
create policy contact_requests_owner_delete on public.contact_requests for delete to authenticated
  using (public.is_portal_owner());
