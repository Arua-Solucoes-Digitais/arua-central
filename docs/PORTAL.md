# Área do cliente: plano e banco (fase 1)

Visão: cada cliente entra com a própria conta, vê o estado do próprio site e conversa com o suporte (o dono);
o dono cadastra clientes e sites e atende os chamados. Banco: projeto Supabase da Aruá Central, **separado**
das lojas dos clientes. Site público e painéis: aplicação estática na Cloudflare, falando com o Supabase.

| Fase | Entrega | Situação |
|---|---|---|
| 1 | Banco, permissões e testes | Feita e aplicada no Supabase em 30/12/2026 |
| 2 | Painel do dono (`/painel`): chamados, clientes, sites, comentários e contatos | Feita; depende da migração `*_owner_moderation.sql` |
| 3 | Painel do cliente: estado do site, chamados | A fazer |
| 4 | Monitoramento: verificador agendado grava `site_checks` | A fazer |
| 5 | Avisos ao dono (queda de site, chamado novo) por e-mail | A fazer |

## O que o banco garante
- Papéis: `owner` (Aruá) e `client` (um cliente). Sem linha em `portal_users`, uma conta logada não vê nada.
- Cliente só lê o que é dele (cliente, sites, verificações, chamados, mensagens) e **não escreve direto em
  nada**. As anotações internas ficam em `client_notes`, que só o dono lê.
- Chamados e mensagens só nascem por `open_ticket()` e `post_message()` (validam, limitam e registram o autor).
  Mensagens não se editam nem se apagam. Cliente pode dar o chamado por resolvido; o resto é do dono.
- Limites: 5 chamados por hora e 20 por dia por cliente; 60 mensagens por hora por conta.
- Contas de login: o dono cria em *Authentication → Users* e liga a um cliente com `link_client_user()`.
- `site_checks` só será escrito pelo verificador (fase 4), nunca por clientes.

## Painel do dono (`/painel`)
- Código em `src/components/portal/` e `src/lib/portal/api.ts`. Só a chave pública vai ao navegador; o acesso é
  decidido pelo banco. A página não aparece em buscadores.
- O dono lê comentários e contatos, muda só a situação e pode apagar (pedidos de exclusão). Ninguém altera o
  texto enviado pelas pessoas. Comentário só vai ao site depois de aprovado.
- Contas de clientes ainda são criadas no painel do Supabase; o painel da Aruá só liga a conta ao cliente.

## Login com Google e Facebook
O dono preenche o e-mail no cadastro do cliente; a pessoa entra com a rede que usa esse e-mail e a conta é ligada
sozinha (`claim_client_access()`). Quem não está cadastrado é recusado antes de a conta nascer
(`hook_only_registered_clients()`). O botão só aparece quando a rede está ligada no Supabase.
1. Ordem obrigatória: migração → gancho ligado → `enable_signup` → redes.
2. Google: console.cloud.google.com/auth/clients → cliente "Web application"; origem `https://aruasolucoes.com.br`;
   retorno `https://nzdxepdkbbimshkkkzge.supabase.co/auth/v1/callback`.
3. Facebook: developers.facebook.com → app com "Login do Facebook", permissão `email`, mesmo endereço de retorno.
4. Cole o ID e a chave secreta em Authentication → Sign In / Providers. A chave secreta nunca vai para o Git.
- Microsoft ficou de fora: pode entregar e-mail não verificado (exige a declaração `xms_edov`). Apple é paga.

## Primeiro dono (uma vez, depois de aplicar a migração)
1. No painel do Supabase: *Authentication → Users → Add user*, com o seu e-mail e uma senha forte
   (10 caracteres ou mais) e "Auto Confirm User" marcado.
2. Torne a conta dona (a API nunca cria donos):
   ```sh
   npx supabase db query --linked --yes "insert into public.portal_users (id, role) select id, 'owner' from auth.users where lower(email) = lower('SEU-EMAIL')"
   ```
3. Confira antes a linha `Target:` do comando: ela precisa mostrar o projeto da Aruá Central.

## Aplicar e testar
```sh
npm run test:portal-schema        # permissões, num PostgreSQL local (PGlite); não toca em banco nenhum
npx supabase db push --remote --dry-run
npx supabase db push --remote
npx supabase config diff && npx supabase config push   # fecha o cadastro público e exige senha de 10+
```
O teste faz 117 verificações (visitante, conta sem vínculo, cliente, cliente inativo e dono). Para provar que
ele pega erros, rode-o com uma cópia da migração quebrada de propósito (`node scripts/test-portal-schema.mjs
caminho.sql`): trocar a regra de leitura de `clients` por `true`, deixar as funções abertas ao visitante ou
tirar a checagem de dono de `post_message` precisam fazê-lo reprovar. As três foram conferidas em 26/12/2026.

## Decisões e limites
- Cliente inativo (`status = 'inativo'`) continua entrando, mas não abre chamados.
- "24 horas": o sistema avisa o dono (fase 5); atender continua sendo uma decisão e uma promessa do dono.
- LGPD: dados de clientes e mensagens ficam no Supabase (Estados Unidos hoje). Antes de ligar clientes reais,
  atualizar a Política de Privacidade e combinar o prazo de guarda das mensagens.
