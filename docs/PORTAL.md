# Área do cliente: plano e banco (fase 1)

Visão: cada cliente entra com a própria conta, vê o estado do próprio site e conversa com o suporte (o dono);
o dono cadastra clientes e sites e atende os chamados. Banco: projeto Supabase da Aruá Central, **separado**
das lojas dos clientes. Site público e painéis: aplicação estática na Cloudflare, falando com o Supabase.

| Fase | Entrega                                                                       | Situação                                                |
| ---- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1    | Banco, permissões e testes                                                    | Feita e aplicada no Supabase em 30/12/2026              |
| 2    | Painel do dono (`/painel`): chamados, clientes, sites, comentários e contatos | Feita e no ar desde 30/12/2026                          |
| 3    | Painel do cliente (`/painel`, conta de cliente): sites e chamados             | Feita; sem migração. O estado "no ar" depende da fase 4 |
| 4    | Monitoramento: verificador agendado grava `site_checks`                       | A fazer                                                 |
| 5    | Avisos ao dono (queda de site, chamado novo) por e-mail                       | A fazer                                                 |

## O que o banco garante

- Papéis: `owner` (Aruá) e `client` (um cliente). Sem linha em `portal_users`, uma conta logada não vê nada.
- Cliente só lê o que é dele (cliente, sites, verificações, chamados, mensagens) e **não escreve direto em
  nada**. As anotações internas ficam em `client_notes`, que só o dono lê.
- Chamados e mensagens só nascem por `open_ticket()` e `post_message()` (validam, limitam e registram o autor).
  Mensagens não se editam nem se apagam. Cliente pode dar o chamado por resolvido; o resto é do dono.
- Limites: 5 chamados por hora e 20 por dia por cliente; 60 mensagens por hora por conta e 120 por cliente
  (o dono tem 600). Envios simultâneos entram em fila, então não furam o limite.
- Contas de login: o dono cria em _Authentication → Users_ e liga a um cliente com `link_client_user()`.
- `site_checks` só será escrito pelo verificador (fase 4), nunca por clientes.

## Painel do dono (`/painel`)

- Código em `src/components/portal/` e `src/lib/portal/api.ts`. Só a chave pública vai ao navegador; o acesso é
  decidido pelo banco. A página não aparece em buscadores.
- O dono lê comentários e contatos, muda só a situação e pode apagar (pedidos de exclusão). Ninguém altera o
  texto enviado pelas pessoas. Comentário só vai ao site depois de aprovado.
- Contas com senha ainda são criadas no painel do Supabase; o painel da Aruá liga a conta ao cliente.
- **Retirar acesso** (aba Clientes) vale na hora e a pessoa não volta sozinha, nem pelo Google ou Facebook. Trocar o
  e-mail do cadastro não tira o acesso de quem já entrou.

## Painel do cliente

- Mesmo endereço do dono (`/painel`); o papel da conta decide a tela. Código em `ClientPanel.tsx`.
- O cliente vê os próprios sites, abre chamado, responde e encerra. Escrever num chamado resolvido o reabre.
- **Ainda não há aviso automático de chamado novo (fase 5):** o dono precisa olhar o painel. Depois de abrir um
  chamado, o cliente recebe um link para avisar pelo WhatsApp.
- Conta com senha criada pela Aruá: troca a senha provisória no primeiro acesso. A troca é cobrada pela tela, não pelo
  banco. Google e Facebook não passam por isso.

### Dar acesso a um cliente

1. Aba Clientes: cadastre o cliente e os sites.
2. Com senha: crie a conta em _Authentication → Users_ ("Auto Confirm User" marcado) e ligue pelo e-mail em "Acesso do
   cliente". Com Google ou Facebook: basta o e-mail no cadastro, quando as redes estiverem ligadas.
3. Envie o endereço `https://aruasolucoes.com.br/painel`.

## Segundo fator do dono

A conta de dono só tem poder com o código do aplicativo autenticador confirmado na sessão (`aal2`). Quem exige é o
banco (`portal_role()`), para senha e para redes sociais; a tela só pede o código.

Ordem para ligar (migração `20261230210000_portal_hardening.sql`):

1. Publicar o site com a tela de segundo fator.
2. Aplicar a migração logo em seguida.
3. O dono entra em `/painel`, troca a senha provisória (obrigatório no primeiro acesso), cadastra o aplicativo e guarda a chave num lugar seguro.
4. Só depois ligar Google e Facebook.

Senhas: o Supabase guarda só o hash (bcrypt), nunca o texto. O site não grava nem registra senha; a única marca é
`password_changed`, que diz que a troca foi feita. Trocar a senha encerra as outras sessões.

Perdeu o celular: digite a chave guardada em outro aplicativo. Sem a chave, remova o fator pela conta do Supabase
(_Authentication → Users_) e cadastre outro logo em seguida: enquanto não houver fator, quem tiver a senha pode
cadastrar o dele. Por isso a conta do Supabase também precisa de verificação em duas etapas.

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

1. No painel do Supabase: _Authentication → Users → Add user_, com o seu e-mail e uma senha forte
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

O teste faz 172 verificações (visitante, conta sem vínculo, cliente, cliente inativo, acesso retirado e dono com e
sem segundo fator) e confere o catálogo: toda tabela com RLS, nenhuma função aberta ao visitante além das três
previstas. Os limites sob envios simultâneos são provados à parte, num PostgreSQL temporário de verdade
(`npm run test:portal-race`; o PGlite atende uma conexão por vez e não reproduz corridas). Os dois rodam no CI.

## Decisões e limites

- Cliente inativo (`status = 'inativo'`) = contrato encerrado: perde o acesso inteiro na hora; reativar devolve.
- Prazo de guarda (decisão do dono, 30/12/2026): 60 dias depois do fim do contrato. O banco grava a data de saída e
  a aba Clientes mostra até quando apagar. **Nada é apagado sozinho**: marque o cliente como inativo no dia em que o
  contrato acabar; até a data mostrada, anote os e-mails em "Acesso do cliente", use "Apagar cliente" e apague essas
  contas no Supabase (_Authentication → Users_). Contrato assinado, notas fiscais e comprovantes ficam fora deste
  sistema e seguem prazos próprios (confirmar com o contador).
- "24 horas": o sistema avisa o dono (fase 5); atender continua sendo uma decisão e uma promessa do dono.
- LGPD: dados de clientes e mensagens ficam no Supabase (Estados Unidos hoje). A Política de
  Privacidade já descreve isso, com o prazo de 60 dias. O contrato com o cliente precisa trazer o mesmo prazo.
