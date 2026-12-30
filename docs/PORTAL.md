# Área do cliente: plano e banco (fase 1)

Visão: cada cliente entra com a própria conta, vê o estado do próprio site e conversa com o suporte (o dono);
o dono cadastra clientes e sites e atende os chamados. Banco: projeto Supabase da Aruá Central, **separado**
das lojas dos clientes. Site público e painéis: aplicação estática na Cloudflare, falando com o Supabase.

| Fase | Entrega                                                                       | Situação                                   |
| ---- | ----------------------------------------------------------------------------- | ------------------------------------------ |
| 1    | Banco, permissões e testes                                                    | Feita e aplicada no Supabase em 30/12/2026 |
| 2    | Painel do dono (`/painel`): chamados, clientes, sites, comentários e contatos | Feita e no ar desde 30/12/2026             |
| 3    | Painel do cliente (`/painel`, conta de cliente): sites e chamados             | Feita e no ar desde 30/12/2026             |
| 4    | Verificação dos sites a cada 5 minutos, com aviso de queda e de volta         | Feita e no ar desde 30/12/2026             |
| 5    | Avisos ao dono por e-mail: chamado novo e resposta de cliente                 | Feita e no ar desde 30/12/2026             |
| 6    | Formulários protegidos e pedido de acesso com convite                         | Feita e no ar desde 30/12/2026             |

## O que o banco garante

- Papéis: `owner` (Aruá) e `client` (um cliente). Sem linha em `portal_users`, uma conta logada não vê nada.
- Cliente só lê o que é dele (cliente, sites, verificações, chamados, mensagens) e **não escreve direto em
  nada**. As anotações internas ficam em `client_notes`, que só o dono lê.
- Chamados e mensagens só nascem por `open_ticket()` e `post_message()` (validam, limitam e registram o autor).
  Mensagens não se editam nem se apagam. Cliente pode dar o chamado por resolvido; o resto é do dono.
- Limites: 5 chamados por hora e 20 por dia por cliente; 60 mensagens por hora por conta e 120 por cliente
  (o dono tem 600). Envios simultâneos entram em fila, então não furam o limite.
- Contas de login: o dono cria em _Authentication → Users_ e liga a um cliente com `link_client_user()`.
- `site_checks` só é escrito pelo verificador, nunca por clientes.

## Painel do dono (`/painel`)

- Código em `src/components/portal/` e `src/lib/portal/api.ts`. Só a chave pública vai ao navegador; o acesso é
  decidido pelo banco. A página não aparece em buscadores.
- O dono lê comentários e contatos, muda só a situação e pode apagar (pedidos de exclusão). Ninguém altera o
  texto enviado pelas pessoas. Comentário só vai ao site depois de aprovado.
- Contas de cliente nascem pelo convite (abaixo). Ligar uma conta já existente continua na aba Clientes.
- **Retirar acesso** (aba Clientes) vale na hora e a pessoa não volta sozinha, nem pelo Google ou Facebook. Trocar o
  e-mail do cadastro não tira o acesso de quem já entrou.

## Painel do cliente

- Mesmo endereço do dono (`/painel`); o papel da conta decide a tela. Código em `ClientPanel.tsx`.
- O cliente vê os próprios sites, abre chamado, responde e encerra. Escrever num chamado resolvido o reabre.
- Depois de abrir um chamado, o cliente recebe um link para avisar pelo WhatsApp. O aviso automático ao dono está em
  "Avisos por e-mail".
- Conta com senha criada pela Aruá: troca a senha provisória no primeiro acesso. A troca é cobrada pela tela, não pelo
  banco. Google e Facebook não passam por isso.

### Dar acesso a um cliente

1. A pessoa pede em `https://aruasolucoes.com.br/cadastro` (nome, empresa, e-mail e telefone). O dono recebe um aviso.
2. Aba **Pedidos de acesso**: confirme por telefone que a pessoa é da empresa, escolha "cliente novo" ou um já
   cadastrado e toque em "Aprovar e gerar convite".
3. "Enviar por e-mail" abre o seu programa de e-mail com o texto pronto; "Copiar mensagem" serve para o webmail. Envie
   **só para o e-mail mostrado**: receber ali é o que prova que o e-mail é da pessoa.
4. A pessoa abre o convite, cria a senha e já entra em `/painel`. Cadastre os sites na aba Clientes.

O convite vale 3 dias e uma vez. Gerar outro cancela o anterior. Recusar cancela o convite, mas o cliente criado na
aprovação continua na aba Clientes. Se o convite vencer e a pessoa pedir de novo, o pedido volta para a fila.

## Formulários públicos

Contato, comentário, pedido de acesso e criação da senha passam pela função `public-forms`
(`supabase/functions/public-forms`). O navegador não grava mais nada direto no banco. Ordem das travas:

1. Só aceita chamadas vindas do site, até 12 KB, com o campo-armadilha vazio.
2. Turnstile: a prova precisa ser válida, do formulário certo e do domínio certo. Com a Cloudflare fora do ar, recusa.
3. Limite por visitante e hora: contato 5, comentário 3, pedido 3, conferir convite 20, criar senha 10. O contador usa
   um código derivado do IP com chave secreta e a data, apagado depois de um dia. O IP não é gravado por nós.
4. O banco valida os campos e mantém os limites gerais.

O código do convite fica depois do `#`: não vai a servidores, registros de acesso nem ao site seguinte. O banco guarda
só o hash. A senha vai do navegador para a função e dela para o login do Supabase, sempre por HTTPS, sem passar por
e-mail nem pelo dono.

Pedidos são apagados 60 dias depois de feitos, pela rotina do Worker. Se o Worker parar, a limpeza para junto.

Já ligado em 30/12/2026, com o fluxo inteiro testado no sistema real. Para refazer do zero (cada passo muda algo externo
e precisa da aprovação do dono):

1. Criar o widget do Turnstile para `aruasolucoes.com.br` e `www.aruasolucoes.com.br`.
2. Gravar `TURNSTILE_SECRET` nos segredos das funções do Supabase, por arquivo temporário em memória, nunca em argumento nem em arquivo no disco.
3. Pôr a chave pública do widget em `src/lib/public-forms.ts`.
4. `npx supabase functions deploy public-forms` e `npm run deploy:notices` (o Worker precisa conhecer o aviso novo).
5. `npx supabase db push --remote` e publicar o site logo em seguida. Entre os dois, o site antigo não consegue guardar
   contatos nem comentários; o WhatsApp segue normal.
6. Conferir que o IP recebido é o do visitante. Em 30/12/2026: é, e os cabeçalhos forjados foram ignorados ou recusados.

## Verificação dos sites

- O mesmo Worker abre cada site acompanhado a cada 5 minutos, até 20 por rodada (`src/worker/site-monitor.ts`). Com
  mais de 20 sites, eles se revezam e cada um é visto com menos frequência.
- Fora do ar = erro 4xx/5xx, sem conexão ou mais de 10 segundos. 401, 403 e 429 contam como no ar: o servidor
  respondeu, só recusou o robô.
- Aviso só depois de duas falhas seguidas (perto de 10 minutos) e um só quando o site volta. Site pausado ou de
  cliente inativo não é verificado.
- Limite: confere se a página inicial responde, não se a loja vende ou se o formulário funciona.
- Os resultados ficam guardados por 30 dias. O painel não mostra como atual um resultado com mais de uma hora.

## Avisos por e-mail

- Mensagem de cliente entra na fila `private.owner_notices` (só o número do chamado). O Worker `arua-avisos`
  (`src/worker/owner-notices.ts`) roda a cada 5 minutos, manda um e-mail com cliente, assunto e urgência, e só então
  apaga da fila. O texto da mensagem nunca vai no e-mail. Se o envio falhar, tenta de novo em 10 minutos; numa falha
  entre enviar e confirmar, o mesmo aviso pode chegar duas vezes.
- O Worker não tem a chave secreta do Supabase: usa a pública e uma chave só dele, da qual o banco guarda o hash.
- Custo: zero enquanto o destino for um endereço verificado na conta da Cloudflare.
- Falhas aparecem em Cloudflare → Workers → `arua-avisos` → Logs. Se o Worker
  parar, a rotina diária "Banco do site (verificação)" falha e o GitHub avisa por e-mail.

Já ligado em 30/12/2026, com e-mail de teste enviado pelo caminho real. Para refazer do zero (cada passo muda algo externo e precisa da aprovação do dono):

1. `npx wrangler email routing addresses create EMAIL-DO-DONO` e clicar no link de confirmação que chega.
2. `npx wrangler email sending enable aruasolucoes.com.br`: cria registros de DNS só em `cf-bounce`; o MX nulo e o
   SPF `-all` do domínio principal ficam como estão. Agendamento novo leva até 15 minutos para começar a rodar.
3. `npx supabase db push --remote` (migração `20261230230000_owner_notices.sql`).
4. Gerar a chave (`openssl rand -hex 32`), gravar o hash em `private.notice_key` e a chave no Worker.
5. `npm run deploy:notices` e `npx wrangler secret put NOME --config deploy/cloudflare/owner-notices.jsonc` para
   `SUPABASE_PUBLISHABLE_KEY`, `NOTICE_KEY` e `OWNER_EMAIL`. O e-mail do dono fica fora do Git (repositório público).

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

O teste faz 275 verificações (visitante, conta sem vínculo, cliente, cliente inativo, acesso retirado e dono com e
sem segundo fator) e confere o catálogo: toda tabela com RLS, nenhuma função aberta ao visitante além das previstas
(nas funções da fila de avisos, a chave do Worker decide). Os limites sob envios simultâneos são provados à parte, num PostgreSQL temporário de verdade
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
