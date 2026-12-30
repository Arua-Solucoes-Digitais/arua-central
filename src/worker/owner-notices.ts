// Worker "arua-avisos" (fases 4 e 5): a cada 5 minutos verifica os sites dos clientes e avisa o dono por e-mail
// sobre chamados com novidade e sites que caíram ou voltaram.
// Publicado à parte do site: deploy/cloudflare/owner-notices.jsonc. Passo a passo em docs/PORTAL.md.
import { rpc, type Env, type Mail } from "./rpc";
import { checkSites } from "./site-monitor";

export type Notice = {
  id: number;
  kind: keyof typeof LABELS;
  client: string;
  subject: string;
  priority: "normal" | "urgente";
};

const FROM = { email: "avisos@aruasolucoes.com.br", name: "Aruá - Avisos" };
const LABELS = {
  novo: "Chamado novo",
  resposta: "Resposta do cliente",
  queda: "Site fora do ar",
  volta: "Site voltou ao ar",
  pedido: "Pedido de acesso",
} as const;
const PANEL = "https://aruasolucoes.com.br/painel";

// Nome e assunto vêm de pessoas: numa linha só, para não quebrar o e-mail.
const line = (text: string, max = 150) => text.replace(/\s+/g, " ").trim().slice(0, max);

export function buildMail(notices: Notice[]): Pick<Mail, "subject" | "text"> {
  const sorted = [...notices].sort(
    (a, b) => Number(b.priority === "urgente") - Number(a.priority === "urgente"),
  );
  const label = (n: Notice) => LABELS[n.kind];
  const first = sorted[0];
  const title =
    sorted.length === 1 && first
      ? `${label(first)}: ${line(first.client, 60)} - ${line(first.subject, 80)}`
      : `${sorted.length} novidades na Área do cliente`;
  const items = sorted.map(
    (n) =>
      `- ${n.priority === "urgente" ? "[URGENTE] " : ""}${label(n)}: ${line(n.client)} - ${line(n.subject)}`,
  );
  return {
    subject: `${first?.priority === "urgente" ? "[URGENTE] " : ""}${title}`,
    text: `${items.join("\n")}\n\nAbrir o painel: ${PANEL}\n\nAviso automático da Área do cliente. Não responda a este e-mail: a resposta não chega ao cliente.`,
  };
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
    // Uma parte falhar não pode impedir a outra. Os sites vêm antes para a queda sair no mesmo e-mail.
    const errors: unknown[] = [];
    for (const [label, task] of [
      ["sites verificados", checkSites],
      ["avisos enviados", sendNotices],
    ] as const)
      try {
        const n = await task(env);
        if (n) console.log(`${label}: ${n}`);
      } catch (e) {
        errors.push(e);
      }
    if (errors.length) throw new AggregateError(errors, errors.map(String).join("; "));
  },
};
