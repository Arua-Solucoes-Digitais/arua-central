// Prova que os limites de chamados e mensagens valem com envios simultâneos. O PGlite atende uma conexão por
// vez e não reproduz corridas; por isso aqui sobe um PostgreSQL temporário, só em soquete local, apagado no fim.
//   npm run test:portal-race      (precisa dos programas do PostgreSQL 14+ instalados)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = "/usr/lib/postgresql";
const version = (existsSync(base) ? readdirSync(base) : [])
  .filter((v) => existsSync(join(base, v, "bin/initdb")))
  .sort((a, b) => Number(b) - Number(a))[0];
if (!version) {
  console.error(
    `PostgreSQL não encontrado em ${base}. Instale o pacote "postgresql" e rode de novo.`,
  );
  process.exit(1);
}
const bin = join(base, version, "bin");
const work = mkdtempSync(join(tmpdir(), "race-"));
const data = join(work, "db");
const quiet = { stdio: "ignore" };
const clients = [];
let total = 0;
let failed = 0;
const check = (label, ok, detail) => {
  total++;
  if (!ok) failed++;
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${label} (${detail})`);
};

try {
  execFileSync("npm", ["init", "-y"], { cwd: work, ...quiet });
  execFileSync("npm", ["install", "pg@8", "--no-audit", "--no-fund"], { cwd: work, ...quiet });
  const pg = createRequire(join(work, "package.json"))("pg");
  execFileSync(
    `${bin}/initdb`,
    ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C"],
    quiet,
  );
  execFileSync(
    `${bin}/pg_ctl`,
    ["-D", data, "-w", "-l", join(work, "log"), "-o", `-c listen_addresses='' -k ${work}`, "start"],
    quiet,
  );
  const connect = async () => {
    const c = new pg.Client({ host: work, user: "postgres", database: "postgres" });
    await c.connect();
    clients.push(c);
    return c;
  };
  const db = await connect();
  await db.query(readFileSync("scripts/portal-test-env.sql", "utf8"));
  for (const f of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(readFileSync(join("supabase/migrations", f), "utf8"));

  const user = (n) => `00000000-0000-0000-0000-00000000000${n}`;
  const client = "10000000-0000-0000-0000-000000000001";
  const ticket = (n) => `30000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  await db.query(`
    insert into auth.users (id, email) values ('${user(1)}','a@exemplo.invalid'), ('${user(2)}','b@exemplo.invalid'), ('${user(3)}','c@exemplo.invalid');
    insert into public.clients (id, name) values ('${client}','Cliente');
    insert into public.portal_users (id, role, client_id) select id, 'client', '${client}' from auth.users;`);

  const as = async (c, uid, sql) => {
    await c.query("begin");
    try {
      await c.query("set local role authenticated");
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
      await c.query(sql);
      await c.query("commit");
      return true;
    } catch (e) {
      await c.query("rollback");
      if (e.code !== "54000") throw e; // só o erro de limite é esperado
      return false;
    }
  };
  const pool = await Promise.all(Array.from({ length: 30 }, connect));
  const accepted = async (jobs) => (await Promise.all(jobs)).filter(Boolean).length;

  const opened = await accepted(
    pool.map((c) => as(c, user(1), "select public.open_ticket('x','y')")),
  );
  check("30 chamados ao mesmo tempo: só 5 entram", opened === 5, `${opened} entraram`);

  await db.query(`
    delete from public.tickets;
    insert into public.tickets (id, client_id, subject) select ('30000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, '${client}', 't' from generate_series(1, 30) i;
    insert into public.ticket_messages (ticket_id, author_id, author_role, body) select '${ticket(1)}', '${user(1)}', 'client', 'm' from generate_series(1, 59);`);
  const one = await accepted(
    pool.map((c, i) => as(c, user(1), `select public.post_message('${ticket(i + 1)}','z')`)),
  );
  check(
    "conta com 59 mensagens, 30 envios em chamados diferentes: só 1 entra",
    one === 1,
    `${one} entraram`,
  );

  await db.query(
    `insert into public.ticket_messages (ticket_id, author_id, author_role, body) select '${ticket(1)}', '${user(2)}', 'client', 'm' from generate_series(1, 55)`,
  );
  const two = await accepted(
    pool.map((c, i) =>
      as(c, user(i % 2 ? 2 : 3), `select public.post_message('${ticket(i + 1)}','z')`),
    ),
  );
  check(
    "cliente com 115 mensagens, duas contas enviando juntas: só 5 entram",
    two === 5,
    `${two} entraram`,
  );

  const service = async (c, sql) => {
    await c.query("begin");
    try {
      await c.query("set local role service_role");
      const r = await c.query(sql);
      await c.query("commit");
      return r.rows[0].v === true;
    } catch (e) {
      await c.query("rollback");
      throw e;
    }
  };
  const visits = await accepted(
    pool.map((c) => service(c, `select public.form_allowed('access','${"a".repeat(64)}') v`)),
  );
  check("30 pedidos juntos do mesmo visitante: só 3 passam", visits === 3, `${visits} passaram`);

  await db.query(`
    insert into auth.users (id, email) values ('${user(4)}','novo@exemplo.invalid');
    insert into public.access_requests (id, name, company, email, phone, consent, status, client_id)
      values ('${ticket(1)}','N','E','novo@exemplo.invalid','38999990000',true,'aprovado','${client}');
    insert into private.access_invites (request_id, token_hash) values ('${ticket(1)}','h');`);
  const used = await accepted(
    pool.map((c) => service(c, `select public.finish_invite('h','${user(4)}') v`)),
  );
  check("o mesmo convite usado 30 vezes ao mesmo tempo: vale uma", used === 1, `${used} valeram`);
} finally {
  await Promise.allSettled(clients.map((c) => c.end()));
  if (existsSync(join(data, "postmaster.pid")))
    execFileSync(`${bin}/pg_ctl`, ["-D", data, "-m", "fast", "-w", "stop"], quiet);
  rmSync(work, { recursive: true, force: true });
}
console.log(`\n${total - failed} de ${total} passaram.`);
process.exit(failed ? 1 : 0);
