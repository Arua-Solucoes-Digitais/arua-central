// Migração 6 (14/12/2026, pedido do responsável): área de Operação comercial.
// - leads: negócios encontrados no Google Maps (ou cadastrados à mão) e a etapa de cada um.
// - lead_activities: histórico de contatos, a base do follow-up.
// - sales_scripts: roteiro de abordagem, editável no painel.
// O roteiro inicial só usa o que o site público já promete. Nada de preço fora dos planos publicados.
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

const SCHEMA = `
create table leads (
  id text primary key,
  place_id text unique check (place_id is null or length(place_id) between 1 and 300),
  name text not null check (length(name) between 1 and 200),
  category text not null default '' check (length(category) <= 120),
  address text not null default '' check (length(address) <= 300),
  phone text not null default '' check (length(phone) <= 40),
  website text not null default '' check (length(website) <= 500),
  maps_url text not null default '' check (length(maps_url) <= 500),
  rating real check (rating is null or rating between 0 and 5),
  rating_count integer check (rating_count is null or rating_count >= 0),
  region text not null default '' check (length(region) <= 120),
  contact_name text not null default '' check (length(contact_name) <= 100),
  stage text not null default 'new' check (
    stage in ('new', 'contacted', 'interested', 'proposal', 'won', 'lost', 'do_not_contact')
  ),
  next_follow_up text check (next_follow_up is null or next_follow_up glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  notes text not null default '' check (length(notes) <= 2000),
  created_by text references users(id) on delete set null,
  created_at text not null default ${NOW},
  updated_at text not null default ${NOW}
);
create index leads_stage on leads(stage);
create index leads_next_follow_up on leads(next_follow_up);

create table lead_activities (
  id text primary key,
  lead_id text not null references leads(id) on delete cascade,
  kind text not null check (kind in ('note', 'call', 'whatsapp', 'visit', 'email', 'stage')),
  content text not null check (length(content) between 1 and 2000),
  created_by text references users(id) on delete set null,
  created_at text not null default ${NOW}
);
create index lead_activities_lead on lead_activities(lead_id, created_at);

create table sales_scripts (
  id text primary key,
  title text not null check (length(title) between 1 and 100),
  kind text not null check (kind in ('guide', 'message')),
  body text not null check (length(body) between 1 and 4000),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  created_at text not null default ${NOW},
  updated_at text not null default ${NOW}
);
`;

// Campos disponíveis: {{empresa}}, {{categoria}}, {{cidade}}, {{responsavel}}, {{meu_nome}}.
const DEFAULT_SCRIPT: [title: string, kind: "guide" | "message", body: string][] = [
  [
    "1. Antes do contato",
    "guide",
    `Abra o perfil da {{empresa}} no Google Maps e anote uma coisa concreta para citar na conversa:
- Tem fotos, horário e telefone atualizados?
- O que os clientes elogiam ou reclamam nas avaliações?
- Tem Instagram? Está ativo?

Escolha o canal nesta ordem: visita, ligação, WhatsApp.
Se a pessoa pedir para não ser contatada, mude a etapa para "Não contatar" e pare por aí.`,
  ],
  [
    "2. Primeira mensagem (WhatsApp)",
    "message",
    `Olá, {{responsavel}}! Aqui é {{meu_nome}}, da Aruá Soluções Digitais.
Vi a {{empresa}} no Google Maps e notei que vocês ainda não têm um site próprio.
Muita gente procura {{categoria}} em {{cidade}} pelo celular antes de decidir onde comprar.
Posso te mostrar em 2 minutos um exemplo de como ficaria a página de vocês, com o contato chegando direto no seu WhatsApp?
Se preferir não receber mensagens, é só me avisar.`,
  ],
  [
    "3. Abertura na ligação ou visita",
    "guide",
    `"Oi, tudo bem? Sou {{meu_nome}}, da Aruá. A gente faz sites e catálogos com pedido pelo WhatsApp para o comércio de {{cidade}}.
Vi a {{empresa}} no Google e queria entender como os clientes chegam até vocês hoje. Tem dois minutinhos?"

Se não for uma boa hora, pergunte quando pode voltar e registre a data como próximo follow-up.`,
  ],
  [
    "4. Perguntas para entender o negócio",
    "guide",
    `Pergunte e escute. Anote as respostas no histórico do lead.
- Como os clientes encontram vocês hoje?
- Quantas pessoas perguntam preço ou cardápio pelo WhatsApp por dia?
- Quanto tempo vocês gastam respondendo as mesmas perguntas?
- Quem cuida do Instagram? Com que frequência posta?
- O que mais atrapalha a venda hoje?`,
  ],
  [
    "5. Demonstração",
    "guide",
    `Mostre um exemplo funcionando, ligado ao problema que a pessoa contou:
- Restaurante ou lanchonete: aruasolucoes.com.br/exemplos/restaurante
- Pousada ou hospedagem: aruasolucoes.com.br/exemplos/pousada
- Outros negócios: aruasolucoes.com.br/demonstracoes
Abra no celular da pessoa, se possível.

Feche com: "Para a {{empresa}}, ficaria assim, com as suas fotos e o seu WhatsApp."`,
  ],
  [
    "6. Respostas para objeções",
    "guide",
    `"Já tenho Instagram."
Ótimo, ele continua. O site aparece no Google, junta tudo numa página só e leva direto para o seu WhatsApp.

"Está caro" ou "agora não tenho dinheiro."
Temos o plano Essencial, o mais simples. Você recebe a proposta por escrito, com escopo, prazo e valor, e decide com calma.

"Não tenho tempo para cuidar disso."
A gente faz tudo e você só aprova antes de ir ao ar.

"Vou pensar."
Combine uma data para retomar e registre como próximo follow-up.

"Emite nota fiscal?" ou "Substitui meu caixa?"
Não. A Aruá cuida da divulgação e do pedido. O seu sistema fiscal continua o mesmo.`,
  ],
  [
    "7. Fechamento",
    "guide",
    `Resuma o que ouviu e proponha o próximo passo:
"Pelo que você me contou, o mais útil para a {{empresa}} seria ___. Posso te mandar a proposta por escrito até ___?"

Os planos publicados são Essencial, Negócio + Redes e Digital Profissional, com valores em aruasolucoes.com.br/planos.
Não ofereça desconto nem prazo que não tenham sido aprovados.
Mude a etapa para "Proposta enviada" e marque o follow-up para 2 dias depois.`,
  ],
  [
    "8. Follow-up 1 (2 dias depois)",
    "message",
    `Oi, {{responsavel}}! Passando para saber se você conseguiu ver o exemplo que te mandei para a {{empresa}}.
Se quiser, te mostro rapidinho por aqui ou passo aí.`,
  ],
  [
    "9. Follow-up 2 (5 dias depois)",
    "message",
    `Oi, {{responsavel}}! Uma dica que vale para qualquer {{categoria}}: manter horário, fotos e WhatsApp atualizados no Google Maps já ajuda quem procura vocês.
Se quiser, te mostro como isso fica junto com um site próprio da {{empresa}}.`,
  ],
  [
    "10. Follow-up 3 (10 dias depois, o último)",
    "message",
    `Oi, {{responsavel}}! Não quero incomodar, então esta é minha última mensagem sobre o site da {{empresa}}.
Se fizer sentido mais para frente, é só chamar por aqui. Sucesso!`,
  ],
  [
    "O que nunca prometer",
    "guide",
    `- Nota fiscal, frente de caixa ou substituir o sistema atual.
- WhatsApp automático, robô de atendimento ou agendamento automático no Instagram.
- Clientes, resultados ou depoimentos que não existem.
- Preço, desconto ou prazo fora do que foi aprovado.
O Tlim é uma demonstração em desenvolvimento: ofereça como piloto, nunca como produto pronto.`,
  ],
];

export function migration6(database: DatabaseSync) {
  database.exec(SCHEMA);
  const insert = database.prepare(
    "insert into sales_scripts (id, title, kind, body, sort_order) values (?, ?, ?, ?, ?)",
  );
  DEFAULT_SCRIPT.forEach(([title, kind, body], index) => {
    insert.run(randomUUID(), title, kind, body, (index + 1) * 10);
  });
}
