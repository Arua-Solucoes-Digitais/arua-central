// Worker "arua-avisos" (fase 5): a cada 5 minutos busca os chamados com novidade e avisa o dono por e-mail.
// Publicado à parte do site: deploy/cloudflare/owner-notices.jsonc. Passo a passo em docs/PORTAL.md.
export type Notice = {
  id: number;
  kind: "novo" | "resposta";
  client: string;
  subject: string;
  priority: "normal" | "urgente";
};

type Mail = { to: string; from: { email: string; name: string }; subject: string; text: string };

export type Env = {
  EMAIL: { send(mail: Mail): Promise<unknown> };
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  NOTICE_KEY: string;
  OWNER_EMAIL: string;
};

const FROM = { email: "avisos@aruasolucoes.com.br", name: "Aruá - Avisos" };
const PANEL = "https://aruasolucoes.com.br/painel";

// Nome e assunto vêm de pessoas: numa linha só, para não quebrar o e-mail.
const line = (text: string, max = 150) => text.replace(/\s+/g, " ").trim().slice(0, max);

export function buildMail(notices: Notice[]): Pick<Mail, "subject" | "text"> {
  const sorted = [...notices].sort(
    (a, b) => Number(b.priority === "urgente") - Number(a.priority === "urgente"),
  );
  const label = (n: Notice) => (n.kind === "novo" ? "Chamado novo" : "Resposta do cliente");
  const first = sorted[0];
  const title =
    sorted.length === 1 && first
      ? `${label(first)}: ${line(first.client, 60)} - ${line(first.subject, 80)}`
      : `${sorted.length} chamados com novidade`;
  const items = sorted.map(
    (n) =>
      `- ${n.priority === "urgente" ? "[URGENTE] " : ""}${label(n)}: ${line(n.client)} - ${line(n.subject)}`,
  );
  return {
    subject: `${first?.priority === "urgente" ? "[URGENTE] " : ""}${title}`,
    text: `${items.join("\n")}\n\nAbrir o painel: ${PANEL}\n\nAviso automático da Área do cliente. Não responda a este e-mail: a resposta não chega ao cliente.`,
  };
}

async function rpc(env: Env, name: string, args: object): Promise<Response> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key: env.NOTICE_KEY, ...args }),
  });
  // O corpo do erro fica fora do registro: pode conter dados.
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r;
}

/** Só confirma depois do envio aceito. Se algo falhar, os avisos voltam para a fila em 10 minutos. */
export async function sendNotices(env: Env): Promise<number> {
  const notices = (await (await rpc(env, "claim_owner_notices", {})).json()) as Notice[];
  if (!notices.length) return 0;
  await env.EMAIL.send({ to: env.OWNER_EMAIL, from: FROM, ...buildMail(notices) });
  await rpc(env, "confirm_owner_notices", { p_ids: notices.map((n) => n.id) });
  return notices.length;
}

export default {
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const sent = await sendNotices(env);
    if (sent) console.log(`avisos enviados: ${sent}`);
  },
};
