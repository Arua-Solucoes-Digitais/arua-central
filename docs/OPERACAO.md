# Operação comercial (Área restrita)

Aba **Operação** do painel `/admin`, só para administradores. Serve para achar pequenos negócios sem site, abordar cada um com um roteiro e não perder nenhum retorno.

## Abas

| Aba            | Para que serve                                                                                |
| -------------- | --------------------------------------------------------------------------------------------- |
| Follow-up      | Leads atrasados, de hoje, dos próximos 7 dias e sem próximo passo, mais a contagem por etapa  |
| Leads          | Todos os leads, com busca por texto e filtro por etapa. Cadastro manual em "Novo lead"        |
| Buscar no Maps | Busca por tipo de negócio e região no Google Maps, com filtros e botão para guardar como lead |
| Roteiro        | Etapas da abordagem e mensagens prontas, editáveis                                            |

Ao abrir um lead, você vê os dados, registra cada contato com a próxima data (atalhos de 2, 5 e 10 dias), o histórico e o roteiro já preenchido. As mensagens têm os botões **Copiar** e **Abrir no WhatsApp**. O WhatsApp abre com o texto pronto e **o envio é sempre manual**.

## Regras

- **Etapas:** Novo, Contatado, Interessado, Proposta enviada, Fechado, Perdido e Não contatar. O primeiro contato registrado muda "Novo" para "Contatado".
- **Não contatar:** quem pedir para não receber mensagens vai para essa etapa. A data de follow-up é apagada e as mensagens ficam bloqueadas. Prefira isso a excluir o lead, para não abordar a mesma pessoa de novo.
- **Roteiro:** os campos `{{empresa}}`, `{{categoria}}`, `{{cidade}}`, `{{responsavel}}` e `{{meu_nome}}` são trocados pelos dados do lead. Só prometa o que existe hoje. Preços só os planos publicados.
- **Repositório público:** o roteiro inicial está na migração 6 e é público. Estratégia comercial interna, descontos e metas ficam no kit privado, nunca aqui.
- **Auditoria:** toda criação, alteração, contato e exclusão vai para `admin_audit_log`.

## Como a busca no Maps funciona

- Usa a **Places API (New)**, Text Search, com o texto "`<tipo>` em `<região>`". Até 20 resultados por página e até 3 páginas.
- Negócios fechados não aparecem. Cada resultado é classificado pelo campo "site" do Maps:
  - **Sem site:** nenhum link.
  - **Só rede social:** Instagram, Facebook, Linktree, WhatsApp e parecidos.
  - **Só plataforma de terceiros:** iFood, Booking, Google Sites e parecidos.
  - **Tem site próprio:** qualquer outro domínio.
- O filtro padrão esconde quem tem site próprio. "Até quantas avaliações" aproxima o porte do negócio: poucas avaliações costumam indicar um negócio pequeno.
- Limite de 30 buscas a cada 10 minutos por administrador, para evitar uma conta alta por engano.

## Configurar a chave do Google

1. No Google Cloud Console, crie um projeto da Aruá e ative o faturamento.
2. Ative a **Places API (New)**.
3. Crie uma chave de API e restrinja-a: só a Places API (New) e, na produção, só o IP do servidor.
4. Defina orçamento e alerta de gastos no faturamento.
5. Coloque a chave **só no servidor**, nunca no navegador nem no Git:
   - Local: `ARUA_GOOGLE_MAPS_API_KEY=<chave> npm run dev`
   - VPS: acrescente `ARUA_GOOGLE_MAPS_API_KEY=<chave>` em `/srv/arua-central/<ambiente>/shared/env` e reinicie o serviço.

Sem a chave, a aba avisa que a busca não está configurada. O resto da Operação funciona normalmente.

## Confirmar antes de usar em produção

- **Preço:** os campos telefone e site entram numa faixa mais cara da Text Search. Confira o valor atual e a cota gratuita na página de preços da Google Maps Platform.
- **Termos do Google:** os termos da Google Maps Platform limitam guardar conteúdo do Places além do `place_id`. A Operação guarda nome, telefone e endereço do lead para o follow-up. Leia os termos de serviço vigentes e decida se mantém assim ou se guarda só o `place_id` e o que você mesmo confirmar no contato.
- **LGPD:** telefone de microempreendedor pode ser dado pessoal. Use só para a abordagem comercial, respeite o pedido de não contato e exclua quando não fizer mais sentido guardar.

## Banco de dados (migração 6)

| Tabela            | Conteúdo                                                           |
| ----------------- | ------------------------------------------------------------------ |
| `leads`           | Negócio, contato, `place_id` único do Google, etapa e próxima data |
| `lead_activities` | Histórico de contatos e mudanças de etapa; sai junto com o lead    |
| `sales_scripts`   | Etapas do roteiro, com tipo "Orientação" ou "Mensagem para enviar" |

Código: `src/server/leads.ts` (servidor), `src/lib/leads.ts` (regras puras), `src/components/admin/operations/` (telas).
