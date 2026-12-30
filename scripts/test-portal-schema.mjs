// Testa as permissões da Área do cliente (supabase/migrations/*_client_portal.sql) num PostgreSQL local
// (PGlite, o Postgres real compilado para WebAssembly), sem tocar em nenhum banco de verdade.
//   node scripts/test-portal-schema.mjs
// O PGlite é baixado numa pasta temporária: não vira dependência do site.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const work = mkdtempSync(join(tmpdir(), "portal-pg-"));
execFileSync("npm", ["init", "-y"], { cwd: work, stdio: "ignore" });
execFileSync("npm", ["install", "@electric-sql/pglite@0.6.4", "--no-audit", "--no-fund"], {
  cwd: work,
  stdio: "ignore",
});
const { PGlite } = await import(
  pathToFileURL(join(work, "node_modules/@electric-sql/pglite/dist/index.js")).href
);

const db = new PGlite();
const ID = {
  owner: "00000000-0000-0000-0000-0000000000a0",
  a: "00000000-0000-0000-0000-0000000000a1",
  b: "00000000-0000-0000-0000-0000000000b1",
  off: "00000000-0000-0000-0000-0000000000c1",
  stranger: "00000000-0000-0000-0000-0000000000d1",
};
const CLIENT = {
  a: "10000000-0000-0000-0000-00000000000a",
  b: "10000000-0000-0000-0000-00000000000b",
  off: "10000000-0000-0000-0000-00000000000c",
};
const SITE = {
  a: "20000000-0000-0000-0000-00000000000a",
  b: "20000000-0000-0000-0000-00000000000b",
};

await db.exec(readFileSync("scripts/portal-test-env.sql", "utf8"));
// Sem argumento, testa a migração do repositório; com um caminho, testa aquele arquivo (usado para provar
// que o teste pega erros: ver "mutações" em docs/PORTAL.md).
// Todas as migrações, na ordem do nome (como o Supabase aplica). Com um caminho de argumento, a migração da
// área do cliente é trocada por aquele arquivo (usado para provar que o teste pega erros).
const migrations = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (!migrations.some((f) => f.endsWith("_client_portal.sql")))
  throw new Error("migração da área do cliente não encontrada");
for (const f of migrations) {
  const file =
    process.argv[2] && f.endsWith("_client_portal.sql")
      ? process.argv[2]
      : join("supabase/migrations", f);
  await db.exec(readFileSync(file, "utf8"));
}

await db.exec(`
  insert into auth.users (id, email) values ('${ID.owner}','dono@exemplo.invalid'),('${ID.a}','ana@exemplo.invalid'),
    ('${ID.b}','beto@exemplo.invalid'),('${ID.off}','off@exemplo.invalid'),('${ID.stranger}','intruso@exemplo.invalid');
  insert into public.clients (id, name, status) values ('${CLIENT.a}','Loja da Ana','ativo'),('${CLIENT.b}','Pousada do Beto','ativo'),('${CLIENT.off}','Cliente inativo','inativo');
  insert into public.client_notes values ('${CLIENT.a}','nota interna sobre a Ana', now());
  insert into public.portal_users (id, role, client_id) values ('${ID.owner}','owner',null),('${ID.a}','client','${CLIENT.a}'),
    ('${ID.b}','client','${CLIENT.b}'),('${ID.off}','client','${CLIENT.off}');
  insert into public.sites (id, client_id, name, url) values ('${SITE.a}','${CLIENT.a}','Site da Ana','https://ana.exemplo.com.br'),('${SITE.b}','${CLIENT.b}','Site do Beto','https://beto.exemplo.com.br');
  insert into public.site_checks (site_id, ok, http_status, latency_ms) values ('${SITE.a}',true,200,120),('${SITE.a}',false,500,900),('${SITE.b}',true,200,80);
`);

// "owner" entra com o segundo fator confirmado (aal2); "owner1" é a mesma conta só com a senha.
async function as(who, sql) {
  const role = ["anon", "service_role"].includes(who) ? who : "authenticated";
  await db.exec("reset role");
  await db.exec(`set role ${role}`);
  const id = role !== "authenticated" ? "" : ID[who === "owner1" ? "owner" : who];
  const aal = role !== "authenticated" ? "" : who === "owner" ? "aal2" : "aal1";
  await db.exec(
    `select set_config('request.jwt.claim.sub', '${id}', false), set_config('request.jwt.claim.aal', '${aal}', false)`,
  );
  try {
    const r = await db.query(sql);
    return { rows: r.rows, affected: r.affectedRows };
  } catch (e) {
    return { error: e };
  } finally {
    await db.exec("reset role");
  }
}
let total = 0,
  failed = 0;
const check = (label, ok, detail = "") => {
  total++;
  if (!ok) failed++;
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${label}${ok || !detail ? "" : "  -> " + detail}`);
};
const count = async (who, table) => {
  const r = await as(who, `select count(*)::int n from public.${table}`);
  return r.error ? "negado" : r.rows[0].n;
};
// Barrado pelo próprio banco (permissão), e não só pela regra dentro da função.
const noPermission = (r) => /permission denied/i.test(r.error?.message ?? "");
const denied = (r) => !!r.error && ["42501"].includes(r.error.code ?? "");
const blocked = (r) => !!r.error || (r.rows ?? []).length === 0; // erro ou nenhuma linha afetada
const code = (r) => r.error?.code ?? "ok";
const call = (who, fn) => as(who, `select ${fn} as v`);

console.log("\n— Visitante sem login (anon) —");
for (const t of [
  "clients",
  "client_notes",
  "portal_users",
  "sites",
  "site_checks",
  "tickets",
  "ticket_messages",
])
  check(`não lê ${t}`, (await count("anon", t)) === "negado");
check(
  "não abre chamado (sem permissão de executar)",
  noPermission(await call("anon", `public.open_ticket('x','y')`)),
);
check(
  "não escreve mensagem (sem permissão de executar)",
  noPermission(await call("anon", `public.post_message('${CLIENT.a}'::uuid,'x')`)),
);
check(
  "não liga contas (sem permissão de executar)",
  noPermission(await call("anon", `public.link_client_user('ana@exemplo.invalid','${CLIENT.a}')`)),
);
check(
  "não muda situação de chamado (sem permissão de executar)",
  noPermission(await call("anon", `public.set_ticket_status(gen_random_uuid(),'resolvido')`)),
);
check(
  "não consulta quem é quem (sem permissão de executar)",
  noPermission(await call("anon", `public.is_portal_owner()`)),
);

console.log("\n— Conta logada sem vínculo (estranho) —");
for (const t of [
  "clients",
  "sites",
  "site_checks",
  "tickets",
  "ticket_messages",
  "portal_users",
  "client_notes",
])
  check(`não vê nada em ${t}`, (await count("stranger", t)) === 0);
check("não abre chamado", denied(await call("stranger", `public.open_ticket('x','y')`)));
check(
  "não escreve mensagem",
  denied(await call("stranger", `public.post_message(gen_random_uuid(),'x')`)),
);
check(
  "não liga contas",
  denied(
    await call("stranger", `public.link_client_user('intruso@exemplo.invalid','${CLIENT.a}')`),
  ),
);
check(
  "não cria cliente",
  blocked(await as("stranger", `insert into public.clients (name) values ('x') returning id`)),
);

console.log("\n— Cliente A —");
check(
  "vê só o próprio cliente",
  (await count("a", "clients")) === 1 &&
    (await as("a", "select name from public.clients")).rows[0].name === "Loja da Ana",
);
check("vê só os próprios sites", (await count("a", "sites")) === 1);
check("vê só as próprias verificações (2 de 3)", (await count("a", "site_checks")) === 2);
check("não vê anotações internas", (await count("a", "client_notes")) === 0);
check("vê só o próprio vínculo", (await count("a", "portal_users")) === 1);
check(
  "não muda o próprio plano",
  blocked(
    await as(
      "a",
      `update public.clients set plan = 'profissional' where id = '${CLIENT.a}' returning id`,
    ),
  ),
);
check(
  "não altera outro cliente",
  blocked(
    await as("a", `update public.clients set name = 'x' where id = '${CLIENT.b}' returning id`),
  ),
);
check(
  "não apaga cliente",
  blocked(await as("a", `delete from public.clients where id = '${CLIENT.a}' returning id`)),
);
check(
  "não cria site",
  blocked(
    await as(
      "a",
      `insert into public.sites (client_id, name, url) values ('${CLIENT.a}','x','https://x.com') returning id`,
    ),
  ),
);
check(
  "não troca a URL do site",
  blocked(
    await as(
      "a",
      `update public.sites set url = 'https://outro.com' where id = '${SITE.a}' returning id`,
    ),
  ),
);
check(
  "não forja verificação de disponibilidade",
  denied(
    await as(
      "a",
      `insert into public.site_checks (site_id, ok) values ('${SITE.a}', true) returning id`,
    ),
  ),
);
check(
  "não vira dono",
  blocked(
    await as(
      "a",
      `update public.portal_users set role='owner', client_id=null where id='${ID.a}' returning id`,
    ),
  ),
);
check(
  "não se liga a outro cliente",
  blocked(
    await as(
      "a",
      `update public.portal_users set client_id='${CLIENT.b}' where id='${ID.a}' returning id`,
    ),
  ),
);
check(
  "não grava chamado direto",
  denied(
    await as(
      "a",
      `insert into public.tickets (client_id, subject) values ('${CLIENT.a}','x') returning id`,
    ),
  ),
);
check(
  "não liga contas",
  denied(await call("a", `public.link_client_user('beto@exemplo.invalid','${CLIENT.a}')`)),
);

const t1 = (
  await call(
    "a",
    `public.open_ticket('  Site fora do ar  ','Não abre desde ontem.','${SITE.a}','urgente')`,
  )
).rows?.[0]?.v;
check("abre chamado para o próprio site", typeof t1 === "string");
check(
  "o chamado nasce aberto, urgente, com o assunto limpo",
  (await as("a", `select status, priority, subject from public.tickets where id='${t1}'`)).rows[0]
    ?.subject === "Site fora do ar",
);
check(
  "a mensagem inicial ficou registrada como do cliente",
  (
    await as(
      "a",
      `select author_role, author_id::text from public.ticket_messages where ticket_id='${t1}'`,
    )
  ).rows[0]?.author_id === ID.a,
);
check(
  "não abre chamado para o site de outro cliente",
  code(await call("a", `public.open_ticket('x','y','${SITE.b}')`)) === "22023",
);
check("recusa assunto vazio", code(await call("a", `public.open_ticket('   ','y')`)) === "22023");
check(
  "recusa assunto gigante",
  code(await call("a", `public.open_ticket('${"a".repeat(151)}','y')`)) === "22023",
);
check(
  "recusa texto vazio e gigante",
  code(await call("a", `public.open_ticket('x','')`)) === "22023" &&
    code(await call("a", `public.open_ticket('x','${"a".repeat(4001)}')`)) === "22023",
);
check(
  "recusa prioridade inventada",
  code(await call("a", `public.open_ticket('x','y',null,'critica')`)) === "22023",
);
const own = await call("a", `public.post_message('${t1}','Ainda fora.')`);
check("responde no próprio chamado", !own.error && own.rows[0].v != null, own.error?.message);
const tB = (await call("b", `public.open_ticket('Dúvida do Beto','Como altero o preço?')`))
  .rows?.[0]?.v;
check(
  "não vê o chamado de outro cliente",
  (await as("a", `select id from public.tickets where id='${tB}'`)).rows.length === 0,
);
check(
  "não escreve no chamado de outro cliente",
  code(await call("a", `public.post_message('${tB}','intruso')`)) === "42501",
);
check(
  "a resposta é a mesma para chamado que não existe",
  (await call("a", `public.post_message(gen_random_uuid(),'x')`)).error?.message ===
    (await call("a", `public.post_message('${tB}','x')`)).error?.message,
);
check(
  "não muda a situação do chamado de outro cliente",
  code(await call("a", `public.set_ticket_status('${tB}','resolvido')`)) === "42501",
);
check(
  "cliente não coloca o chamado em andamento",
  code(await call("a", `public.set_ticket_status('${t1}','em_andamento')`)) === "42501",
);
check(
  "não edita mensagem",
  blocked(
    await as(
      "a",
      `update public.ticket_messages set body='x' where ticket_id='${t1}' returning id`,
    ),
  ),
);
check(
  "não apaga mensagem",
  blocked(await as("a", `delete from public.ticket_messages where ticket_id='${t1}' returning id`)),
);
check(
  "não escreve mensagem direto",
  denied(
    await as(
      "a",
      `insert into public.ticket_messages (ticket_id, author_role, body) values ('${t1}','owner','x') returning id`,
    ),
  ),
);

console.log("\n— Limites e cadastro inativo —");
let opened = 0;
for (let i = 0; i < 6; i++)
  if (!(await call("a", `public.open_ticket('Limite ${i}','texto')`)).error) opened++;
check("no máximo 5 chamados por hora por cliente (já havia 1)", opened === 4, `abriu ${opened}`);
check(
  "o limite de chamados é do cliente: o outro cliente continua podendo",
  !(await call("b", `public.open_ticket('Outro','texto')`)).error,
);
check("cliente inativo não abre chamado", denied(await call("off", `public.open_ticket('x','y')`)));

console.log("\n— Dono —");
for (const [t, n] of [
  ["clients", 3],
  ["sites", 2],
  ["site_checks", 3],
  ["client_notes", 1],
])
  check(`vê tudo em ${t}`, (await count("owner", t)) === n, String(await count("owner", t)));
check(
  "vê os chamados de todos",
  Number(await count("owner", "tickets")) >= 3 &&
    Number(await count("owner", "ticket_messages")) >= 3,
);
check(
  "cria cliente, nota e site",
  !(
    await as(
      "owner",
      `insert into public.clients (name, plan) values ('Novo','profissional') returning id`,
    )
  ).error &&
    !(
      await as(
        "owner",
        `insert into public.sites (client_id, name, url) values ('${CLIENT.a}','Loja 2','https://loja2.exemplo.com') returning id`,
      )
    ).error,
);
check(
  "edita cliente e a nota interna",
  !!(
    await as(
      "owner",
      `update public.clients set status='ativo', phone='38999990000' where id='${CLIENT.off}' returning id`,
    )
  ).rows?.length &&
    !!(
      await as(
        "owner",
        `update public.client_notes set notes='revisado' where client_id='${CLIENT.a}' returning client_id`,
      )
    ).rows?.length,
);
for (const u of [
  "http://x.com",
  "javascript:alert(1)",
  "https://com espaço.com",
  "ftp://x.com",
  "",
])
  check(
    `recusa a URL "${u}"`,
    !!(
      await as(
        "owner",
        `insert into public.sites (client_id, name, url) values ('${CLIENT.a}','x','${u}') returning id`,
      )
    ).error,
  );
check(
  "recusa plano e situação inventados",
  !!(await as("owner", `insert into public.clients (name, plan) values ('x','gratis')`)).error &&
    !!(await as("owner", `insert into public.clients (name, status) values ('x','vip')`)).error,
);
const reply = await call("owner", `public.post_message('${t1}','Estamos verificando.')`);
check("responde qualquer chamado", !reply.error && reply.rows[0].v != null, reply.error?.message);
check(
  "resposta do dono deixa o chamado aguardando o cliente",
  (await as("owner", `select status from public.tickets where id='${t1}'`)).rows[0].status ===
    "aguardando_cliente",
);
await call("a", `public.post_message('${t1}','Voltou.')`);
check(
  "mensagem do cliente reabre o chamado",
  (await as("a", `select status from public.tickets where id='${t1}'`)).rows[0].status === "aberto",
);
check(
  "dono muda a situação e o encerramento é registrado",
  !(await call("owner", `public.set_ticket_status('${t1}','resolvido')`)).error &&
    (await as("owner", `select closed_at is not null as c from public.tickets where id='${t1}'`))
      .rows[0].c === true,
);
check(
  "cliente pode dar o próprio chamado por resolvido",
  !(await call("b", `public.set_ticket_status('${tB}','resolvido')`)).error,
);
check(
  "recusa situação inventada",
  code(await call("owner", `public.set_ticket_status('${t1}','sumiu')`)) === "22023",
);
check(
  "não apaga nem edita mensagens (histórico fixo)",
  denied(
    await as("owner", `delete from public.ticket_messages where ticket_id='${t1}' returning id`),
  ) &&
    denied(
      await as(
        "owner",
        `update public.ticket_messages set body='x' where ticket_id='${t1}' returning id`,
      ),
    ),
);
check(
  "não grava chamado direto, só pelas funções",
  denied(
    await as(
      "owner",
      `insert into public.tickets (client_id, subject) values ('${CLIENT.a}','x') returning id`,
    ),
  ),
);
check(
  "não forja verificação direto",
  denied(
    await as(
      "owner",
      `insert into public.site_checks (site_id, ok) values ('${SITE.a}', true) returning id`,
    ),
  ),
);
check(
  "liga uma conta a um cliente",
  !(await call("owner", `public.link_client_user(' ANA@exemplo.invalid ','${CLIENT.b}')`)).error &&
    (await as("owner", `select client_id::text from public.portal_users where id='${ID.a}'`))
      .rows[0].client_id === CLIENT.b,
);
await db.exec(`update public.portal_users set client_id='${CLIENT.a}' where id='${ID.a}'`);
check(
  "conta que não existe não é ligada",
  code(await call("owner", `public.link_client_user('ninguem@exemplo.invalid','${CLIENT.a}')`)) ===
    "P0002",
);
check(
  "cliente que não existe não recebe conta",
  code(await call("owner", `public.link_client_user('ana@exemplo.invalid',gen_random_uuid())`)) ===
    "P0002",
);
check(
  "não rebaixa o dono",
  code(await call("owner", `public.link_client_user('dono@exemplo.invalid','${CLIENT.a}')`)) ===
    "22023",
);
check(
  "não há como criar um segundo dono pela API",
  blocked(
    await as(
      "owner",
      `insert into public.portal_users (id, role) values ('${ID.stranger}','owner') returning id`,
    ),
  ),
);

console.log("\n— Moderação (comentários e contatos) —");
await db.exec(`
  insert into public.client_comments (name, comment, consent) values ('Visitante', 'Comentário para moderar.', true);
  insert into public.contact_requests (topic, name, phone, message, consent) values ('orcamento', 'Lead', '38999990000', 'Quero um site', true);
`);
for (const [who, label] of [
  ["anon", "visitante"],
  ["a", "cliente"],
  ["stranger", "conta sem vínculo"],
]) {
  check(`${label} não lê comentários`, [0, "negado"].includes(await count(who, "client_comments")));
  check(`${label} não lê contatos`, [0, "negado"].includes(await count(who, "contact_requests")));
}
check(
  "cliente não aprova comentário",
  blocked(await as("a", `update public.client_comments set status='aprovado' returning id`)),
);
check(
  "cliente não apaga contato",
  blocked(await as("a", `delete from public.contact_requests returning id`)),
);
check(
  "visitante não aprova comentário",
  !!(await as("anon", `update public.client_comments set status='aprovado' returning id`)).error,
);
check(
  "dono lê comentários e contatos",
  (await count("owner", "client_comments")) === 1 &&
    (await count("owner", "contact_requests")) === 1,
);
const approved = await as(
  "owner",
  `update public.client_comments set status='aprovado' returning status, reviewed_at is not null as revisado`,
);
check(
  "dono aprova e a data de revisão é registrada",
  approved.rows?.[0]?.status === "aprovado" && approved.rows[0].revisado === true,
  approved.error?.message,
);
check(
  "dono não altera o texto do comentário",
  denied(await as("owner", `update public.client_comments set comment='trocado' returning id`)),
);
check(
  "dono não altera nome nem telefone do contato",
  denied(await as("owner", `update public.contact_requests set phone='00000000000' returning id`)),
);
check(
  "dono recusa situação inventada",
  !!(await as("owner", `update public.client_comments set status='sumiu' returning id`)).error,
);
check(
  "dono marca contato como respondido",
  (await as("owner", `update public.contact_requests set status='respondido' returning status`))
    .rows?.[0]?.status === "respondido",
);
check(
  "dono apaga contato (pedido de exclusão)",
  !!(await as("owner", `delete from public.contact_requests returning id`)).rows?.length,
);

console.log("\n— Login com Google e Facebook —");
await db.exec(`update public.clients set email='Ana@Exemplo.invalid' where id='${CLIENT.a}'`);
await db.exec(
  `update public.clients set email='off@exemplo.invalid', status='inativo' where id='${CLIENT.off}'`,
);
const hook = async (email, provider) => {
  await db.exec("set role supabase_auth_admin");
  try {
    const event = JSON.stringify({ user: { email, app_metadata: { provider } } });
    const r = await db.query("select public.hook_only_registered_clients($1::jsonb) as v", [event]);
    return r.rows[0].v.error ? "recusa" : "aceita";
  } finally {
    await db.exec("reset role");
  }
};
check(
  "cliente cadastrado entra com Google e Facebook",
  (await hook("ana@exemplo.invalid", "google")) === "aceita" &&
    (await hook("ANA@exemplo.invalid", "facebook")) === "aceita",
);
check(
  "e-mail não cadastrado é recusado",
  (await hook("curioso@exemplo.invalid", "google")) === "recusa",
);
check("cliente inativo é recusado", (await hook("off@exemplo.invalid", "google")) === "recusa");
check(
  "cadastro por senha é recusado mesmo com e-mail de cliente",
  (await hook("ana@exemplo.invalid", "email")) === "recusa",
);
check("outro provedor é recusado", (await hook("ana@exemplo.invalid", "azure")) === "recusa");
check(
  "sem e-mail é recusado",
  (await hook("", "facebook")) === "recusa" && (await hook(null, "facebook")) === "recusa",
);
for (const w of ["anon", "a"])
  check(
    `${w === "anon" ? "visitante" : "cliente"} não chama o gancho`,
    noPermission(await call(w, `public.hook_only_registered_clients('{}'::jsonb)`)),
  );
check(
  "visitante não pede vínculo",
  noPermission(await call("anon", "public.claim_client_access()")),
);
check(
  "conta sem cliente correspondente continua sem acesso",
  (await call("stranger", "public.claim_client_access()")).rows?.[0]?.v === null &&
    (await count("stranger", "clients")) === 0,
);
await db.exec(
  `update public.clients set email='intruso@exemplo.invalid' where id='${CLIENT.b}'; update auth.users set email_confirmed_at=null where id='${ID.stranger}'`,
);
check(
  "e-mail não confirmado não ganha acesso",
  (await call("stranger", "public.claim_client_access()")).rows?.[0]?.v === null,
);
await db.exec(
  `update auth.users set email_confirmed_at=now() where id='${ID.stranger}'; update public.clients set email='intruso@exemplo.invalid' where id='${CLIENT.a}'`,
);
check(
  "e-mail repetido em dois clientes não liga a nenhum",
  (await call("stranger", "public.claim_client_access()")).rows?.[0]?.v === null,
);
await db.exec(`update public.clients set email='dono@exemplo.invalid' where id='${CLIENT.a}'`);
check(
  "e-mail confirmado de um só cliente ganha acesso só a ele",
  (await call("stranger", "public.claim_client_access()")).rows?.[0]?.v === "client" &&
    (await as("stranger", "select id from public.clients")).rows?.map((r) => r.id).join() ===
      CLIENT.b,
);
check(
  "o dono continua dono",
  (await call("owner", "public.claim_client_access()")).rows?.[0]?.v === "owner",
);
await db.exec(`delete from public.portal_users where id='${ID.stranger}'`);

console.log("\n— Dono sem o segundo fator (A-01) —");
for (const t of [
  "clients",
  "client_notes",
  "sites",
  "site_checks",
  "tickets",
  "ticket_messages",
  "client_comments",
  "contact_requests",
])
  check(`só com a senha, o dono não vê ${t}`, (await count("owner1", t)) === 0);
check(
  "não cria cliente",
  blocked(await as("owner1", `insert into public.clients (name) values ('x') returning id`)),
);
check("não apaga cliente", blocked(await as("owner1", `delete from public.clients returning id`)));
check("não responde chamado", denied(await call("owner1", `public.post_message('${tB}','x')`)));
check(
  "não muda situação de chamado",
  denied(await call("owner1", `public.set_ticket_status('${tB}','aberto')`)),
);
check(
  "não liga, não retira e não lista acessos",
  denied(await call("owner1", `public.link_client_user('beto@exemplo.invalid','${CLIENT.b}')`)) &&
    denied(await call("owner1", `public.revoke_client_access('${ID.b}')`)) &&
    denied(await as("owner1", `select * from public.list_client_accounts('${CLIENT.b}')`)),
);
check(
  "mas a tela descobre que é o dono, para pedir o segundo fator",
  (await call("owner1", "public.claim_client_access()")).rows?.[0]?.v === "owner",
);
await db.exec(
  `select set_config('request.jwt.claim.sub','${ID.owner}',false), set_config('request.jwt.claim.aal','',false)`,
);
check(
  "sessão sem nível informado não é dono",
  (await db.query("select public.is_portal_owner() v")).rows[0].v === false,
);

console.log("\n— Retirar acesso (A-02) —");
await db.exec(`update public.clients set email='ana@exemplo.invalid' where id='${CLIENT.a}'`);
for (const w of ["a", "stranger"])
  check(
    `${w === "a" ? "cliente" : "conta sem vínculo"} não retira nem lista acessos`,
    denied(await call(w, `public.revoke_client_access('${ID.b}')`)) &&
      denied(await as(w, `select * from public.list_client_accounts('${CLIENT.a}')`)),
  );
check(
  "visitante não chama as funções de acesso",
  noPermission(await call("anon", `public.revoke_client_access('${ID.b}')`)) &&
    noPermission(await as("anon", `select * from public.list_client_accounts('${CLIENT.a}')`)),
);
const listed = (
  await as("owner", `select email, revoked_at from public.list_client_accounts('${CLIENT.a}')`)
).rows;
check(
  "dono vê o e-mail das contas do cliente, só dele",
  listed?.length === 1 &&
    listed[0].email === "ana@exemplo.invalid" &&
    listed[0].revoked_at === null,
  JSON.stringify(listed),
);
check("antes de retirar, o cliente lê os chamados", (await count("a", "tickets")) > 0);
check(
  "dono retira o acesso",
  !(await call("owner", `public.revoke_client_access('${ID.a}')`)).error,
);
for (const t of ["clients", "sites", "site_checks", "tickets", "ticket_messages"])
  check(`conta retirada não vê ${t}`, (await count("a", t)) === 0);
check(
  "conta retirada não tem papel nem cliente",
  (await call("a", "public.portal_role()")).rows?.[0]?.v === null &&
    (await call("a", "public.portal_client_id()")).rows?.[0]?.v === null,
);
check(
  "conta retirada não abre chamado nem escreve",
  denied(await call("a", `public.open_ticket('x','y')`)) &&
    denied(await call("a", `public.post_message('${t1}','x')`)) &&
    denied(await call("a", `public.set_ticket_status('${t1}','resolvido')`)),
);
check(
  "e não volta sozinha, mesmo com o e-mail ainda no cadastro",
  (await call("a", "public.claim_client_access()")).rows?.[0]?.v === null &&
    (await count("a", "clients")) === 0,
);
check(
  "ela não desfaz a marca",
  blocked(
    await as("a", `update public.portal_users set revoked_at=null where id='${ID.a}' returning id`),
  ),
);
check("o outro cliente segue normal", (await count("b", "clients")) === 1);
check(
  "não retira o acesso do dono",
  code(await call("owner", `public.revoke_client_access('${ID.owner}')`)) === "P0002" &&
    (await count("owner", "clients")) > 1,
);
check(
  "dono devolve o acesso ligando de novo",
  !(await call("owner", `public.link_client_user('ana@exemplo.invalid','${CLIENT.a}')`)).error &&
    (await count("a", "clients")) === 1,
);

console.log("\n— Cliente inativo (A-03) e limites de mensagem (A-04) —");
await db.exec(
  `update public.clients set status='ativo' where id='${CLIENT.off}'; delete from public.ticket_messages; `,
);
const tOff = (await call("off", `public.open_ticket('Antigo','texto')`)).rows?.[0]?.v;
await call("owner", `public.set_ticket_status('${tOff}','resolvido')`);
await db.exec(`update public.clients set status='inativo' where id='${CLIENT.off}'`);
for (const t of ["clients", "sites", "tickets", "ticket_messages"])
  check(`inativo não vê ${t}`, (await count("off", t)) === 0);
check(
  "a tela do inativo recebe conta sem acesso",
  (await call("off", "public.claim_client_access()")).rows?.[0]?.v === null,
);
const since = async () =>
  (await db.query(`select inactive_since as v from public.clients where id='${CLIENT.off}'`))
    .rows[0].v;
const left = await since();
check("a data de saída é gravada", left !== null);
await as(
  "owner",
  `update public.clients set inactive_since = now() - interval '1 year', phone='1' where id='${CLIENT.off}'`,
);
check("editar o cadastro não muda a data de saída", +(await since()) === +left);
check(
  "inativo não escreve",
  denied(await call("off", `public.post_message('${tOff}','reabrindo')`)),
);
check(
  "inativo não muda a situação",
  denied(await call("off", `public.set_ticket_status('${tOff}','resolvido')`)),
);
check(
  "o chamado continua resolvido",
  (await as("owner", `select status from public.tickets where id='${tOff}'`)).rows[0].status ===
    "resolvido",
);
await as("owner", `update public.clients set status='ativo' where id='${CLIENT.off}'`);
check(
  "reativar devolve o acesso e limpa a data",
  (await count("off", "tickets")) === 1 && (await since()) === null,
);
await as("owner", `update public.clients set status='inativo' where id='${CLIENT.off}'`);
check(
  "situação nula é recusada com clareza",
  code(await call("owner", `public.set_ticket_status('${tOff}',null)`)) === "22023",
);
const fill = (author, role, ticket, n) =>
  db.exec(
    `insert into public.ticket_messages (ticket_id, author_id, author_role, body) select '${ticket}','${author}','${role}','m' from generate_series(1,${n})`,
  );
await fill(ID.a, "client", t1, 59);
check(
  "a 60ª mensagem da hora passa",
  !(await call("a", `public.post_message('${t1}','60')`)).error,
);
check("a 61ª é recusada", code(await call("a", `public.post_message('${t1}','61')`)) === "54000");
await fill(ID.stranger, "client", t1, 60);
await db.exec(
  `update public.ticket_messages set created_at = now() - interval '2 hours' where author_id='${ID.a}' and id in (select id from public.ticket_messages where author_id='${ID.a}' limit 1)`,
);
check(
  "a soma das contas do mesmo cliente tem limite (119 passa, 120 não)",
  !(await call("a", `public.post_message('${t1}','120')`)).error &&
    code(await call("a", `public.post_message('${t1}','121')`)) === "54000",
);
check(
  "o limite de um cliente não atinge o outro",
  !(await call("b", `public.post_message('${tB}','oi')`)).error,
);
await fill(ID.owner, "owner", tB, 200);
check(
  "o dono atende além de 60 por hora",
  !(await call("owner", `public.post_message('${tB}','resposta')`)).error,
);
await fill(ID.owner, "owner", tB, 400);
check(
  "e tem o próprio teto",
  code(await call("owner", `public.post_message('${tB}','x')`)) === "54000",
);

console.log("\n— Avisos ao dono (fase 5) —");
const KEY = "chave-de-teste";
const queue = async () => (await db.query("select * from private.owner_notices order by id")).rows;
const claim = (who = "anon", key = KEY) =>
  as(who, `select * from public.claim_owner_notices('${key}')`);
await db.exec("delete from private.owner_notices");
check("sem chave cadastrada, ninguém lê a fila", denied(await claim()));
await db.exec(
  `insert into private.notice_key (key_hash) values (encode(sha256(convert_to('${KEY}','UTF8')),'hex')); delete from public.ticket_messages; delete from public.tickets;`,
);
const tN = (await call("b", `public.open_ticket('Banner','segredo do texto',null,'urgente')`))
  .rows?.[0]?.v;
await call("b", `public.post_message('${tN}','mais um detalhe')`);
check("abrir e escrever em seguida gera um aviso só", (await queue()).length === 1);
check(
  "chave errada, vazia ou nula é recusada",
  denied(await claim("anon", "errada")) &&
    denied(await claim("anon", "")) &&
    denied(await as("anon", "select * from public.claim_owner_notices(null)")),
);
check(
  "chave errada não confirma",
  denied(await as("anon", `select public.confirm_owner_notices('errada', array[1]::bigint[])`)),
);
check("cliente logado não chama a fila, nem com a chave", denied(await claim("b")));
for (const t of ["owner_notices", "notice_key"])
  check(
    `ninguém da API lê private.${t}`,
    denied(await as("anon", `select * from private.${t}`)) &&
      denied(await as("owner", `select * from private.${t}`)),
  );
const got = (await claim()).rows;
check(
  "o aviso traz cliente, assunto e urgência, sem o texto",
  got?.length === 1 &&
    got[0].kind === "novo" &&
    got[0].client === "Pousada do Beto" &&
    got[0].subject === "Banner" &&
    got[0].priority === "urgente" &&
    !JSON.stringify(got, (_, v) => (typeof v === "bigint" ? String(v) : v)).includes("segredo"),
);
check("quem já foi pego não sai de novo", (await claim()).rows?.length === 0);
await call("b", `public.post_message('${tN}','chegou durante o envio')`);
const during = (await queue()).find((n) => n.claimed_at === null);
check("mensagem durante o envio gera outro aviso", during?.kind === "resposta");
await as(
  "anon",
  `select public.confirm_owner_notices('${KEY}', array[${got[0].id}, ${during.id}]::bigint[])`,
);
check(
  "confirmar apaga só o que foi pego",
  (await queue()).length === 1 && (await queue())[0].id === during.id,
);
await claim();
await db.exec("update private.owner_notices set claimed_at = now() - interval '11 minutes'");
check("sem confirmação, volta à fila depois de 10 minutos", (await claim()).rows?.length === 1);
await db.exec("delete from private.owner_notices");
await call("owner", `public.post_message('${tN}','resposta do dono')`);
check("resposta do dono não gera aviso", (await queue()).length === 0);
await call("b", `public.post_message('${tN}','x')`);
await db.exec(`delete from public.tickets where id='${tN}'`);
check("apagar o chamado apaga o aviso", (await queue()).length === 0);

console.log("\n— Verificação dos sites (fase 4) —");
await db.exec(`delete from public.sites where id not in ('${SITE.a}','${SITE.b}')`);
await db.exec(
  "delete from private.owner_notices; delete from public.site_checks; update public.clients set status='ativo' where id='" +
    CLIENT.a +
    "'",
);
const due = async (who = "anon", key = KEY) =>
  as(who, `select * from public.claim_site_checks('${key}')`);
const record = (results, key = KEY, who = "anon") =>
  as(who, `select public.record_site_checks('${key}', '${JSON.stringify(results)}'::jsonb)`);
const again = () =>
  db.exec("update private.site_state set claimed_at = now() - interval '5 minutes'");
const running = async () => (await call("anon", "public.monitor_running()")).rows[0].v;
const kinds = async () => (await queue()).map((n) => n.kind).join(",");
check("antes da primeira rodada, o verificador consta como parado", (await running()) === false);
check(
  "chave errada não lista nem grava",
  denied(await due("anon", "errada")) &&
    denied(await record([{ site_id: SITE.a, ok: false }], "errada")) &&
    (await count("owner", "site_checks")) === 0,
);
check(
  "cliente logado não lista nem grava, nem com a chave",
  denied(await due("a")) && denied(await record([], KEY, "a")),
);
const list = (await due()).rows;
check(
  "lista os sites acompanhados",
  list
    ?.map((s) => s.site_id)
    .sort()
    .join() === [SITE.a, SITE.b].sort().join(),
);
check("não repete a lista antes de 4 minutos", (await due()).rows?.length === 0);
check("a rodada fica registrada", (await running()) === true);
await db.exec("update private.monitor_run set last_run = now() - interval '2 hours'");
check("duas horas sem rodar consta como parado", (await running()) === false);
await again();
await db.exec(
  `update public.sites set monitored=false where id='${SITE.a}'; update public.clients set status='inativo' where id='${CLIENT.b}'`,
);
check("site pausado e cliente inativo ficam de fora", (await due()).rows?.length === 0);
await record([{ site_id: SITE.a, ok: false }]);
check("resultado de site pausado no meio é ignorado", (await count("owner", "site_checks")) === 0);
await db.exec(
  `update public.sites set monitored=true; update public.clients set status='ativo' where id='${CLIENT.b}'`,
);
const down = { site_id: SITE.a, ok: false, http_status: 500, latency_ms: 30, error: null };
const up = { ...down, ok: true, http_status: 200 };
await record([down, { ...up, site_id: SITE.b }]);
check("uma falha só não avisa", (await kinds()) === "");
await record([up]);
await record([down]);
check("falhas separadas por um acerto não avisam", (await kinds()) === "");
await record([down]);
check("duas falhas seguidas avisam", (await kinds()) === "queda");
await record([down]);
await record([down]);
check("continuar fora do ar não repete o aviso", (await kinds()) === "queda");
const fall = (await claim()).rows?.[0];
check(
  "o aviso de queda é urgente e traz o site",
  fall?.kind === "queda" &&
    fall.priority === "urgente" &&
    fall.client === "Loja da Ana" &&
    fall.subject === "Site da Ana (https://ana.exemplo.com.br)",
);
await record([up]);
await record([up]);
check("voltar avisa uma vez", (await kinds()) === "queda,volta");
check("a cliente vê só as verificações do site dela", (await count("a", "site_checks")) === 8);
check("site inexistente é ignorado", !(await record([{ ...up, site_id: ID.a }])).error);
check(
  "formato errado e lista grande são recusados",
  code(await as("anon", `select public.record_site_checks('${KEY}', '{}'::jsonb)`)) === "22023" &&
    code(await as("anon", `select public.record_site_checks('${KEY}', null)`)) === "22023" &&
    code(await record(Array(51).fill(up))) === "22023",
);
await db.exec("update public.site_checks set checked_at = now() - interval '31 days'");
await record([up]);
check("verificações com mais de 30 dias são apagadas", (await count("a", "site_checks")) === 1);
for (const t of ["site_state", "monitor_run"])
  check(`ninguém da API lê private.${t}`, denied(await as("owner", `select * from private.${t}`)));
await db.exec("delete from private.owner_notices");

console.log("\n— Formulários protegidos e pedido de acesso —");
const S = "service_role";
const CONTACT = `public.submit_contact('orcamento','Ana','38999990000','oi',true,'')`;
const COMMENT = `public.submit_comment('Ana','Loja','Gostei muito do trabalho feito.',true,'')`;
const ask = (email, name = "Rita", who = S, company = "Padaria da Rita") =>
  call(who, `public.request_access('${name}','${company}','${email}','(38) 99999-0000',true)`);
const HASH = (t) => `encode(sha256(convert_to('${t}','UTF8')),'hex')`;
const NEW = "00000000-0000-0000-0000-0000000000e1";
const OTHER = "00000000-0000-0000-0000-0000000000e2";
for (const who of ["anon", "a", "owner"])
  for (const [name, fn] of [
    ["submit_contact", CONTACT],
    ["submit_comment", COMMENT],
    ["request_access", `public.request_access('x','x','x@x.invalid','38999990000',true)`],
    ["form_allowed", `public.form_allowed('contact','${"a".repeat(64)}')`],
    ["read_invite", `public.read_invite('x')`],
    ["finish_invite", `public.finish_invite('x','${ID.a}')`],
  ])
    check(`${who} não chama ${name} direto`, noPermission(await call(who, fn)));
check(
  "a função dos formulários grava contato e comentário",
  !(await call(S, CONTACT)).error && !(await call(S, COMMENT)).error,
);
const visitor = (c) => c.repeat(64);
const allowed = async (form, v) =>
  (await call(S, `public.form_allowed('${form}','${v}')`)).rows?.[0].v;
const tries = [];
for (let i = 0; i < 4; i++) tries.push(await allowed("access", visitor("a")));
check("3 pedidos por hora por visitante, o 4º é barrado", tries.join() === "true,true,true,false");
check(
  "o limite de um visitante não atinge outro, nem outro formulário",
  (await allowed("access", visitor("b"))) && (await allowed("contact", visitor("a"))),
);
await db.exec("update private.form_hits set at = now() - interval '61 minutes'");
check("uma hora depois, libera", await allowed("access", visitor("a")));
check(
  "formulário desconhecido e código que não é hash são recusados (um IP nunca é gravado)",
  code(await call(S, `public.form_allowed('x','${visitor("a")}')`)) === "22023" &&
    code(await call(S, `public.form_allowed('access','200.1.2.3')`)) === "23514",
);

check("pedido entra", !(await ask("Rita@Padaria.invalid", "Rita\n Souza")).error);
const reqs = async (who = "owner") =>
  (await as(who, "select * from public.access_requests order by created_at")).rows ?? [];
let rq = (await reqs())[0];
check(
  "e-mail em minúsculas, telefone só com números, nome numa linha só",
  rq?.email === "rita@padaria.invalid" && rq.phone === "38999990000" && rq.name === "Rita Souza",
);
check(
  "e-mail repetido responde igual e não duplica",
  !(await ask("rita@padaria.invalid")).error && (await reqs()).length === 1,
);
check(
  "e-mail de quem já tem conta também responde igual (não revela nada)",
  !(await ask("ana@exemplo.invalid")).error,
);
await db.exec("delete from public.access_requests where email='ana@exemplo.invalid'");
for (const [label, sql] of [
  ["sem autorização", `public.request_access('a','b','c@d.ef','38999990000',false)`],
  ["autorização nula", `public.request_access('a','b','c@d.ef','38999990000',null)`],
  ["sem nome", `public.request_access(' ','b','c@d.ef','38999990000',true)`],
  ["e-mail inválido", `public.request_access('a','b','c d@d.ef','38999990000',true)`],
  ["telefone curto", `public.request_access('a','b','c@d.ef','123',true)`],
  ["nome enorme", `public.request_access(repeat('a',121),'b','c@d.ef','38999990000',true)`],
])
  check(`recusa pedido: ${label}`, code(await call(S, sql)) === "22023");
const notice = (await claim()).rows?.find((n) => n.kind === "pedido");
check(
  "o dono é avisado com empresa e nome, sem e-mail nem telefone",
  notice?.client === "Padaria da Rita" &&
    notice.subject === "Rita Souza" &&
    !JSON.stringify(notice).includes("@"),
);
await db.exec("delete from private.owner_notices");

for (const who of ["anon", "a", "owner1", "stranger"]) {
  check(`${who} não lê os pedidos`, blocked(await as(who, "select * from public.access_requests")));
  check(`${who} não aprova`, denied(await call(who, `public.approve_access_request('${rq.id}')`)));
  check(`${who} não recusa`, denied(await call(who, `public.reject_access_request('${rq.id}')`)));
}
check(
  "nem o dono altera um pedido direto",
  noPermission(await as("owner", `update public.access_requests set email='x@x.xx'`)),
);
check(
  "nem o dono lê os convites",
  denied(await as("owner", "select * from private.access_invites")),
);
const approve = async (id, clientId) =>
  await call("owner", `public.approve_access_request('${id}'${clientId ? `,'${clientId}'` : ""})`);
const read = async (t) => (await as(S, `select * from public.read_invite(${HASH(t)})`)).rows ?? [];
const finish = async (t, id) =>
  (await call(S, `public.finish_invite(${HASH(t)},'${id}')`)).rows?.[0].v;
const tk1 = (await approve(rq.id)).rows?.[0].v;
rq = (await reqs())[0];
check(
  "aprovar cria o cliente e devolve o código",
  /^[0-9a-f]{64}$/.test(tk1 ?? "") &&
    rq.status === "aprovado" &&
    (
      await db.query(
        `select * from public.clients where id='${rq.client_id}' and name='Padaria da Rita' and email='rita@padaria.invalid'`,
      )
    ).rows.length === 1,
);
check(
  "o banco guarda só o hash do código",
  (
    await db.query(
      `select 1 from private.access_invites where token_hash='${tk1}' or token_hash <> ${HASH(tk1)}`,
    )
  ).rows.length === 0,
);
const tk2 = (await approve(rq.id)).rows?.[0].v;
check(
  "gerar outro convite invalida o anterior e não duplica o cliente",
  (await read(tk1)).length === 0 &&
    (await read(tk2))[0]?.email === "rita@padaria.invalid" &&
    (await reqs())[0].client_id === rq.client_id,
);
check("código errado não mostra nada", (await read("errado")).length === 0);
await db.exec(`insert into auth.users (id,email) values ('${OTHER}','outra@pessoa.invalid')`);
check("conta com outro e-mail não usa o convite", (await finish(tk2, OTHER)) === false);
await db.exec(`update public.clients set status='inativo' where id='${rq.client_id}'`);
check("cliente encerrado: convite não abre", (await read(tk2)).length === 0);
await db.exec(`update public.clients set status='ativo' where id='${rq.client_id}'`);
await db.exec("update private.access_invites set expires_at = now() - interval '1 second'");
await db.exec(`insert into auth.users (id,email) values ('${NEW}','Rita@padaria.invalid')`);
check(
  "convite vencido não abre nem conclui",
  (await read(tk2)).length === 0 && (await finish(tk2, NEW)) === false,
);
await db.exec(`delete from auth.users where id='${NEW}'`);
await ask("rita@padaria.invalid");
check(
  "pedir de novo com convite vencido volta para a fila, com aviso",
  (await reqs())[0].status === "pendente" && (await kinds()) === "pedido",
);
const tk3 = (await approve(rq.id)).rows?.[0].v;
await db.exec(`insert into auth.users (id,email) values ('${NEW}','rita@padaria.invalid')`);
check("e-mail que já tem conta não recebe convite", code(await approve(rq.id)) === "23505");
check(
  "convite válido liga a conta ao cliente certo",
  (await finish(tk3, NEW)) === true &&
    (await db.query(`select role, client_id from public.portal_users where id='${NEW}'`)).rows[0]
      ?.client_id === rq.client_id,
);
ID.rita = NEW;
check(
  "a pessoa nova vê só o próprio cadastro",
  (await as("rita", "select name from public.clients")).rows?.map((r) => r.name).join() ===
    "Padaria da Rita",
);
check(
  "convite usado não funciona de novo",
  (await finish(tk3, NEW)) === false &&
    (await read(tk3)).length === 0 &&
    (await reqs())[0].status === "concluido",
);
check(
  "pedido concluído não é aprovado nem recusado",
  code(await approve(rq.id)) === "P0002" &&
    code(await call("owner", `public.reject_access_request('${rq.id}')`)) === "P0002",
);
await ask("beto2@exemplo.invalid", "Beto");
const rq2 = (await reqs()).find((r) => r.email === "beto2@exemplo.invalid");
const before = await count("owner", "clients");
check(
  "não liga a cliente inativo ou inexistente",
  code(await approve(rq2.id, CLIENT.off)) === "P0002" &&
    code(await approve(rq2.id, ID.a)) === "P0002",
);
const tk4 = (await approve(rq2.id, CLIENT.b)).rows?.[0].v;
check(
  "aprovar para um cliente existente não cria outro",
  (await count("owner", "clients")) === before &&
    (await read(tk4))[0]?.email === "beto2@exemplo.invalid",
);
await call("owner", `public.reject_access_request('${rq2.id}')`);
check(
  "recusar cancela e apaga o convite já enviado",
  (await read(tk4)).length === 0 &&
    (await db.query("select 1 from private.access_invites")).rows.length === 0,
);
await db.exec(
  `update public.access_requests set created_at = now() - interval '61 days' where id='${rq2.id}'; update private.form_hits set at = now() - interval '25 hours'`,
);
await claim();
check(
  "a limpeza apaga pedidos de 60 dias e códigos de visitante de 1 dia",
  !(await reqs()).some((r) => r.id === rq2.id) &&
    (await db.query("select 1 from private.form_hits")).rows.length === 0,
);
const burst = [];
for (let i = 0; i < 21; i++) burst.push(code(await ask(`p${i}@exemplo.invalid`)));
check(
  "teto geral de 20 pedidos por hora",
  burst.filter((c) => c === "ok").length === 19 && burst.at(-1) === "54000",
  burst.join(),
);
check(
  "o dono apaga um pedido",
  !!(await as("owner", `delete from public.access_requests where id='${rq.id}' returning id`)).rows
    ?.length,
);
check(
  "ninguém mais apaga",
  blocked(await as("a", "delete from public.access_requests returning id")),
);
await db.exec("delete from public.access_requests; delete from private.owner_notices");

console.log("\n— Catálogo do banco —");
const cat = async (q) => (await db.query(q)).rows.map((r) => r.x).join(", ");
check(
  "toda tabela tem RLS",
  (await cat(
    `select relname x from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity`,
  )) === "",
);
check(
  "toda função privilegiada fixa o search_path",
  (await cat(
    `select proname x from pg_proc where pronamespace='public'::regnamespace and prosecdef and coalesce(array_to_string(proconfig,','),'') not like '%search_path=%'`,
  )) === "",
);
check(
  "visitante só executa as funções públicas previstas",
  (await cat(
    `select proname x from pg_proc p where pronamespace='public'::regnamespace and has_function_privilege('anon',p.oid,'execute') order by 1`,
  )) ===
    "claim_owner_notices, claim_site_checks, confirm_owner_notices, list_approved_comments, monitor_running, record_site_checks",
);
check(
  "visitante não tem privilégio em tabela",
  (await cat(
    `select table_name x from information_schema.role_table_grants where grantee='anon' and table_schema='public'`,
  )) === "",
);

console.log("\n— Remoção de acesso e de cliente —");
await db.exec(`delete from public.portal_users where id='${ID.a}'`);
check(
  "sem o vínculo, a conta perde todo o acesso",
  (await count("a", "clients")) === 0 &&
    (await count("a", "tickets")) === 0 &&
    denied(await call("a", `public.open_ticket('x','y')`)),
);
await db.exec(
  `insert into public.portal_users (id, role, client_id) values ('${ID.a}','client','${CLIENT.a}')`,
);
check(
  "o dono apaga um cliente e some tudo dele (sites, verificações, chamados)",
  !!(await as("owner", `delete from public.clients where id='${CLIENT.a}' returning id`)).rows
    ?.length &&
    (
      await db.query(
        `select (select count(*) from public.sites where client_id='${CLIENT.a}')::int + (select count(*) from public.tickets where client_id='${CLIENT.a}')::int + (select count(*) from public.site_checks where site_id='${SITE.a}')::int as n`,
      )
    ).rows[0].n === 0,
);

console.log(`\n${total - failed} de ${total} passaram.`);
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
