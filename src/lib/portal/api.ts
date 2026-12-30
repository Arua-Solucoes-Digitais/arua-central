// Área do cliente (painel do dono e painel do cliente): acesso ao banco da Aruá Central no Supabase.
// Só a chave pública vai ao navegador. Quem pode o quê é decidido pelo banco (regras de acesso em
// supabase/migrations); estas funções só montam as consultas e traduzem os erros.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const PORTAL_ENABLED = url !== "" && key !== "";

let client: SupabaseClient | undefined;

/** Só no navegador (efeitos e cliques), nunca durante a renderização no servidor. */
export function portal(): SupabaseClient {
  if (!PORTAL_ENABLED) throw new Error("Painel indisponível neste ambiente.");
  client ??= createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Volta do Google/Facebook: só um código de uso único na URL (PKCE), nunca o token.
      flowType: "pkce",
      detectSessionInUrl: true,
      storageKey: "arua-painel",
    },
  });
  return client;
}

// ---------------------------------------------------------------- tipos
export const PLANS = {
  essencial: "Essencial",
  "negocio-redes": "Negócio + Redes",
  profissional: "Digital Profissional",
  outro: "Outro",
} as const;
export type Plan = keyof typeof PLANS;

export const TICKET_STATUS = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  aguardando_cliente: "Aguardando o cliente",
  resolvido: "Resolvido",
} as const;
export type TicketStatus = keyof typeof TICKET_STATUS;

export const COMMENT_STATUS = {
  pendente: "Pendente",
  aprovado: "Aprovado",
  recusado: "Recusado",
} as const;
export type CommentStatus = keyof typeof COMMENT_STATUS;

export const CONTACT_STATUS = {
  novo: "Novo",
  respondido: "Respondido",
  arquivado: "Arquivado",
} as const;
export type ContactStatus = keyof typeof CONTACT_STATUS;

/** Entrada do dono: "password" = falta trocar a senha provisória; "enroll" = ainda não cadastrou o aplicativo; "verify" = falta o código desta sessão. */
export type OwnerStep = "ok" | "password" | "enroll" | "verify";
export type Session =
  | { status: "signedOut" }
  | { status: "signedIn"; email: string; role: null }
  | { status: "signedIn"; email: string; role: "client"; step: "ok" | "password" }
  | { status: "signedIn"; email: string; role: "owner"; step: OwnerStep };

export type Client = {
  id: string;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  plan: Plan;
  status: "ativo" | "inativo";
  created_at: string;
  inactive_since: string | null;
};
export type ClientInput = Omit<Client, "id" | "created_at" | "inactive_since">;

/** Prazo prometido na Política de Privacidade para apagar os dados depois do fim do contrato. */
export const RETENTION_DAYS = 60;
export function deleteBy(inactiveSince: string): Date {
  const d = new Date(inactiveSince);
  d.setDate(d.getDate() + RETENTION_DAYS);
  return d;
}

export type Site = { id: string; client_id: string; name: string; url: string; monitored: boolean };
export type SiteInput = Omit<Site, "id">;

export type Check = {
  site_id: string;
  ok: boolean;
  http_status: number | null;
  checked_at: string;
};

export type TicketSummary = {
  id: string;
  subject: string;
  status: TicketStatus;
  priority: "normal" | "urgente";
  updated_at: string;
  client: string;
  site: string | null;
};
export type Message = {
  id: number;
  author_role: "owner" | "client";
  body: string;
  created_at: string;
};

export type Comment = {
  id: string;
  name: string;
  company: string;
  comment: string;
  status: CommentStatus;
  created_at: string;
};
export type Contact = {
  id: string;
  topic: string;
  name: string;
  phone: string;
  message: string;
  status: ContactStatus;
  created_at: string;
};

// ---------------------------------------------------------------- validação (espelha o banco)
export const LIMITS = {
  passwordMin: 10, // igual a minimum_password_length em supabase/config.jsonc
  clientName: 120,
  contactName: 120,
  email: 160,
  phone: 30,
  notes: 5000,
  siteName: 120,
  url: 300,
  subject: 150,
  message: 4000,
} as const;

export function clientProblem(c: ClientInput): string | null {
  if (!c.name.trim()) return "Informe o nome do cliente.";
  if (c.name.trim().length > LIMITS.clientName)
    return `Use até ${LIMITS.clientName} caracteres no nome.`;
  if (c.contact_name.length > LIMITS.contactName) return "Nome do contato muito longo.";
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email.trim())) return "E-mail inválido.";
  if (c.email.length > LIMITS.email) return "E-mail muito longo.";
  if (c.phone.length > LIMITS.phone) return "Telefone muito longo.";
  if (!(c.plan in PLANS)) return "Escolha um plano.";
  return null;
}

export function siteProblem(s: Pick<SiteInput, "name" | "url">): string | null {
  if (!s.name.trim()) return "Informe o nome do site.";
  if (s.name.trim().length > LIMITS.siteName)
    return `Use até ${LIMITS.siteName} caracteres no nome.`;
  if (!/^https:\/\/[^\s]+$/.test(s.url.trim())) return "O endereço precisa começar com https://";
  if (s.url.trim().length > LIMITS.url) return "Endereço muito longo.";
  return null;
}

/** O site guarda o telefone como a pessoa digitou (em geral só DDD + número); o WhatsApp exige o código do país. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
}

// ---------------------------------------------------------------- erros
type DbError = { code?: string; message?: string } | null;

/** Traduz o erro do banco para uma mensagem que o dono entenda. Nunca repassa detalhes técnicos. */
export function friendly(error: DbError): string {
  switch (error?.code) {
    case "42501":
      return "Sem permissão para isso.";
    case "22023":
      return "Dados inválidos. Confira os campos.";
    case "23514":
      return "Algum campo está fora do formato aceito.";
    case "23505":
      return "Já existe um registro igual.";
    case "54000":
      return "Limite de envios atingido. Tente de novo mais tarde.";
    case "P0002":
      return error.message?.startsWith("conta não encontrada")
        ? "Conta não encontrada. Crie primeiro em Authentication → Users, no painel do Supabase."
        : "Registro não encontrado.";
    default:
      return "Não foi possível concluir agora. Tente de novo.";
  }
}

async function run<T>(query: PromiseLike<{ data: T | null; error: DbError }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(friendly(error));
  return data as T;
}

// ---------------------------------------------------------------- sessão
export async function readSession(): Promise<Session> {
  const sb = portal();
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (!user) return { status: "signedOut" };
  // Também liga a conta ao cliente cadastrado com o mesmo e-mail, no primeiro acesso.
  const role = await run<string | null>(sb.rpc("claim_client_access"));
  const email = user.email ?? "";
  if (role === "owner")
    return { status: "signedIn", email, role, step: await ownerStep(user.user_metadata) };
  if (role !== "client") return { status: "signedIn", email, role: null };
  // Conta criada pela Aruá com senha provisória: troca no primeiro acesso. Google e Facebook não têm senha aqui.
  const temporary =
    user.app_metadata.provider === "email" && user.user_metadata["password_changed"] !== true;
  return { status: "signedIn", email, role, step: temporary ? "password" : "ok" };
}

// ---------------------------------------------------------------- segundo fator (dono)
// Quem exige é o banco (portal_role() só reconhece o dono com aal2); aqui decidimos qual tela mostrar.
async function ownerStep(metadata: Record<string, unknown>): Promise<OwnerStep> {
  const { data, error } = await portal().auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new Error(friendly(null));
  if (data.currentLevel === "aal2") return "ok";
  if (data.nextLevel === "aal2") return "verify";
  // A marca só guarda que a troca foi feita, nunca a senha.
  return metadata["password_changed"] === true ? "enroll" : "password";
}

export function passwordProblem(password: string, repeated: string): string | null {
  if (password.length < LIMITS.passwordMin)
    return `Use pelo menos ${LIMITS.passwordMin} caracteres.`;
  // O Supabase guarda a senha com bcrypt, que só considera 72 bytes.
  if (new TextEncoder().encode(password).length > 72) return "Use uma senha mais curta.";
  if (password !== repeated) return "As duas senhas não são iguais.";
  return null;
}

/** Troca a senha provisória e derruba as outras sessões. A senha vai só para o Supabase, por HTTPS. */
export async function changePassword(password: string, repeated: string): Promise<void> {
  const problem = passwordProblem(password, repeated);
  if (problem) throw new Error(problem);
  const { auth } = portal();
  const { error } = await auth.updateUser({ password, data: { password_changed: true } });
  if (error?.code === "same_password") throw new Error("Escolha uma senha diferente da atual.");
  if (error?.code === "weak_password") throw new Error("Senha fraca. Escolha uma mais difícil.");
  if (error) throw new Error("Não foi possível trocar a senha. Saia, entre de novo e repita.");
  await auth.signOut({ scope: "others" });
}

export type Enrollment = { factorId: string; qrCode: string; secret: string };

/** Começa o cadastro do aplicativo autenticador. Tentativas anteriores não confirmadas são descartadas. */
export async function startEnrollment(): Promise<Enrollment> {
  const { mfa } = portal().auth;
  const { data: factors, error: listError } = await mfa.listFactors();
  if (listError) throw new Error(friendly(null));
  for (const f of factors.all)
    if (f.factor_type === "totp" && f.status === "unverified")
      await mfa.unenroll({ factorId: f.id });
  const { data, error } = await mfa.enroll({
    factorType: "totp",
    friendlyName: "Painel da Aruá",
    issuer: "Aruá",
  });
  if (error) throw new Error("Não foi possível gerar o código agora. Tente de novo.");
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

/** Confirma o código de 6 números. Sem factorId, usa o aplicativo já cadastrado. */
export async function confirmCode(code: string, factorId?: string): Promise<void> {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) throw new Error("Digite os 6 números do aplicativo.");
  const { mfa } = portal().auth;
  let id = factorId;
  if (!id) {
    const { data, error } = await mfa.listFactors();
    if (error) throw new Error(friendly(null));
    id = data.totp[0]?.id;
  }
  if (!id) throw new Error("Nenhum aplicativo cadastrado nesta conta.");
  const { error } = await mfa.challengeAndVerify({ factorId: id, code: digits });
  if (error) throw new Error("Código incorreto ou vencido. Digite o que aparece agora.");
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await portal().auth.signInWithPassword({ email: email.trim(), password });
  // Mensagem única de propósito: não revela se o e-mail existe.
  if (error) throw new Error("E-mail ou senha incorretos.");
}

export const SOCIAL = { google: "Google", facebook: "Facebook" } as const;
export type SocialProvider = keyof typeof SOCIAL;

/** Redes ligadas no Supabase. O botão só aparece quando a rede está configurada lá. */
export async function socialProviders(): Promise<SocialProvider[]> {
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    const { external } = (await r.json()) as { external?: Record<string, boolean> };
    return (Object.keys(SOCIAL) as SocialProvider[]).filter((p) => external?.[p] === true);
  } catch {
    return [];
  }
}

export async function signInWith(provider: SocialProvider): Promise<void> {
  const { error } = await portal().auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
  });
  if (error) throw new Error("Não foi possível abrir o login agora. Tente de novo.");
}

/** Erro na volta da rede social. O texto da URL nunca é mostrado: qualquer um pode montar um link com ele. */
export function returnProblem(location: string): string | null {
  const u = new URL(location);
  const read = (name: string) =>
    u.searchParams.get(name) ?? new URLSearchParams(u.hash.slice(1)).get(name) ?? "";
  if (!read("error") && !read("error_description")) return null;
  if (read("error") === "access_denied" && !read("error_code")) return "Login cancelado.";
  return read("error_description").includes("cadastro_nao_autorizado")
    ? "Este e-mail ainda não tem acesso. Fale com a Aruá pelo WhatsApp para liberar."
    : "Não foi possível entrar por essa rede. Tente de novo.";
}

export async function signOut(): Promise<void> {
  await portal().auth.signOut();
}

// ---------------------------------------------------------------- chamados
type TicketRow = Omit<TicketSummary, "client" | "site"> & {
  clients: { name: string } | null;
  sites: { name: string } | null;
};

export async function listTickets(status: TicketStatus | "todos"): Promise<TicketSummary[]> {
  let q = portal()
    .from("tickets")
    .select("id,subject,status,priority,updated_at,clients(name),sites(name)")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (status !== "todos") q = q.eq("status", status);
  // Sem tipos gerados do banco, a biblioteca supõe listas; numa relação N:1 a API devolve um objeto.
  const rows = await run(q.overrideTypes<TicketRow[], { merge: false }>());
  return rows.map(({ clients, sites, ...t }) => ({
    ...t,
    client: clients?.name ?? "",
    site: sites?.name ?? null,
  }));
}

export async function listMessages(ticketId: string): Promise<Message[]> {
  return run<Message[]>(
    portal()
      .from("ticket_messages")
      .select("id,author_role,body,created_at")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true }),
  );
}

export async function replyTicket(ticketId: string, body: string): Promise<void> {
  const text = body.trim();
  if (!text) throw new Error("Escreva a resposta.");
  if (text.length > LIMITS.message) throw new Error(`Use até ${LIMITS.message} caracteres.`);
  await run(portal().rpc("post_message", { p_ticket_id: ticketId, p_body: text }));
}

export async function setTicketStatus(ticketId: string, status: TicketStatus): Promise<void> {
  await run(portal().rpc("set_ticket_status", { p_ticket_id: ticketId, p_status: status }));
}

export type TicketInput = {
  subject: string;
  body: string;
  site_id: string;
  priority: TicketSummary["priority"];
};

export function ticketProblem(t: TicketInput): string | null {
  if (!t.subject.trim()) return "Escreva o assunto.";
  if (t.subject.trim().length > LIMITS.subject)
    return `Use até ${LIMITS.subject} caracteres no assunto.`;
  if (!t.body.trim()) return "Conte o que você precisa.";
  if (t.body.trim().length > LIMITS.message)
    return `Use até ${LIMITS.message} caracteres na mensagem.`;
  return null;
}

/** Abre um chamado do próprio cliente (o banco descobre qual é pela conta). */
export async function openTicket(t: TicketInput): Promise<string> {
  const problem = ticketProblem(t);
  if (problem) throw new Error(problem);
  return run<string>(
    portal().rpc("open_ticket", {
      p_subject: t.subject.trim(),
      p_body: t.body.trim(),
      p_site_id: t.site_id || null,
      p_priority: t.priority,
    }),
  );
}

// ---------------------------------------------------------------- painel do cliente
export type OwnData = {
  name: string;
  plan: Plan;
  sites: Site[];
  checks: Record<string, Check>;
};

/** Cadastro e sites do cliente que está logado. As regras do banco só devolvem a linha dele. */
export async function readOwnData(): Promise<OwnData> {
  const rows = await run<{ id: string; name: string; plan: Plan }[]>(
    portal().from("clients").select("id,name,plan"),
  );
  const own = rows[0];
  if (!own) throw new Error("O seu acesso foi encerrado. Fale com a Aruá.");
  const sites = await listSites(own.id);
  const checks = await latestChecks(sites.map((s) => s.id));
  return { name: own.name, plan: own.plan, sites, checks };
}

// ---------------------------------------------------------------- clientes e sites
export async function listClients(): Promise<Client[]> {
  return run<Client[]>(
    portal()
      .from("clients")
      .select("id,name,contact_name,email,phone,plan,status,created_at,inactive_since")
      .order("name"),
  );
}

const cleanClient = (c: ClientInput): ClientInput => ({
  name: c.name.trim(),
  contact_name: c.contact_name.trim(),
  email: c.email.trim(),
  phone: c.phone.trim(),
  plan: c.plan,
  status: c.status,
});

export async function saveClient(c: ClientInput, id?: string): Promise<string> {
  const problem = clientProblem(c);
  if (problem) throw new Error(problem);
  const sb = portal().from("clients");
  const row = await run<{ id: string }>(
    id
      ? sb.update(cleanClient(c)).eq("id", id).select("id").single()
      : sb.insert(cleanClient(c)).select("id").single(),
  );
  return row.id;
}

export async function deleteClient(id: string): Promise<void> {
  await run(portal().from("clients").delete().eq("id", id));
}

export async function readNotes(clientId: string): Promise<string> {
  const rows = await run<{ notes: string }[]>(
    portal().from("client_notes").select("notes").eq("client_id", clientId),
  );
  return rows[0]?.notes ?? "";
}

export async function saveNotes(clientId: string, notes: string): Promise<void> {
  if (notes.length > LIMITS.notes) throw new Error(`Use até ${LIMITS.notes} caracteres.`);
  await run(
    portal()
      .from("client_notes")
      .upsert({ client_id: clientId, notes, updated_at: new Date().toISOString() }),
  );
}

export async function listSites(clientId: string): Promise<Site[]> {
  return run<Site[]>(
    portal()
      .from("sites")
      .select("id,client_id,name,url,monitored")
      .eq("client_id", clientId)
      .order("created_at"),
  );
}

export async function saveSite(s: SiteInput, id?: string): Promise<void> {
  const problem = siteProblem(s);
  if (problem) throw new Error(problem);
  const row = {
    client_id: s.client_id,
    name: s.name.trim(),
    url: s.url.trim(),
    monitored: s.monitored,
  };
  const sb = portal().from("sites");
  await run(id ? sb.update(row).eq("id", id) : sb.insert(row));
}

export async function deleteSite(id: string): Promise<void> {
  await run(portal().from("sites").delete().eq("id", id));
}

/** O verificador roda a cada 5 minutos; resultado com mais de uma hora não vale como situação atual. */
export function siteStatus(
  site: Pick<Site, "monitored">,
  check: Check | undefined,
  now = Date.now(),
): string {
  if (!site.monitored) return "Verificação pausada";
  if (!check) return "Aguardando a primeira verificação";
  const at = new Date(check.checked_at);
  const time = at.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  if (now - at.getTime() > 60 * 60 * 1000) return `Sem verificação recente (última: ${time})`;
  return `${check.ok ? "No ar" : "Fora do ar"} · verificado em ${time}`;
}

/** Última verificação de cada site (gravada pelo Worker arua-avisos). */
export async function latestChecks(siteIds: string[]): Promise<Record<string, Check>> {
  if (!siteIds.length) return {};
  const rows = await run<Check[]>(
    portal()
      .from("site_checks")
      .select("site_id,ok,http_status,checked_at")
      .in("site_id", siteIds)
      .order("checked_at", { ascending: false })
      .limit(siteIds.length * 20),
  );
  const latest: Record<string, Check> = {};
  for (const r of rows) latest[r.site_id] ??= r;
  return latest;
}

export type Account = {
  user_id: string;
  email: string;
  linked_at: string;
  revoked_at: string | null;
};

export async function listAccounts(clientId: string): Promise<Account[]> {
  return run<Account[]>(portal().rpc("list_client_accounts", { p_client_id: clientId }));
}

export async function revokeAccount(userId: string): Promise<void> {
  await run(portal().rpc("revoke_client_access", { p_user_id: userId }));
}

export async function linkUser(email: string, clientId: string): Promise<void> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) throw new Error("E-mail inválido.");
  await run(portal().rpc("link_client_user", { p_email: email.trim(), p_client_id: clientId }));
}

// ---------------------------------------------------------------- pedidos de acesso
export const REQUEST_STATUS = {
  pendente: "Pendentes",
  aprovado: "Aprovados",
  recusado: "Recusados",
  concluido: "Concluídos",
} as const;
export type RequestStatus = keyof typeof REQUEST_STATUS;
export type AccessRequest = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: RequestStatus;
  client_id: string | null;
  created_at: string;
};

export async function listAccessRequests(
  status: RequestStatus | "todos",
): Promise<AccessRequest[]> {
  let q = portal()
    .from("access_requests")
    .select("id,name,company,email,phone,status,client_id,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "todos") q = q.eq("status", status);
  return run<AccessRequest[]>(q);
}

/** Aprova e devolve o código do convite, que o banco não mostra de novo. Sem clientId, cria um cliente. */
export async function approveAccess(id: string, clientId?: string): Promise<string> {
  const { data, error } = await portal().rpc("approve_access_request", {
    p_id: id,
    p_client_id: clientId || null,
  });
  if (error?.code === "23505")
    throw new Error("Esse e-mail já tem conta. Ligue a conta ao cliente na aba Clientes.");
  if (error) throw new Error(friendly(error));
  return data as string;
}

export async function rejectAccess(id: string): Promise<void> {
  await run(portal().rpc("reject_access_request", { p_id: id }));
}

export async function deleteAccessRequest(id: string): Promise<void> {
  await run(portal().from("access_requests").delete().eq("id", id));
}

/** O código vai depois do "#": o navegador não manda essa parte a nenhum servidor nem ao site seguinte. */
export const inviteUrl = (token: string, origin: string) => `${origin}/cadastro/#convite=${token}`;

export const inviteText = (name: string, link: string) =>
  `Olá, ${name}!\n\nSeu pedido de acesso à Área do cliente da Aruá foi aprovado. Abra o endereço abaixo e crie a sua senha:\n\n${link}\n\nO endereço é pessoal, vale por 3 dias e funciona uma vez só. Não encaminhe este e-mail. A Aruá nunca pede a sua senha.\n\nAruá Soluções Digitais`;

export function inviteMail(r: Pick<AccessRequest, "name" | "email">, link: string): string {
  const subject = "Seu acesso à Área do cliente da Aruá";
  return `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(inviteText(r.name, link))}`;
}

// ---------------------------------------------------------------- moderação
export async function listComments(status: CommentStatus | "todos"): Promise<Comment[]> {
  let q = portal()
    .from("client_comments")
    .select("id,name,company,comment,status,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "todos") q = q.eq("status", status);
  return run<Comment[]>(q);
}

export async function setCommentStatus(id: string, status: CommentStatus): Promise<void> {
  await run(portal().from("client_comments").update({ status }).eq("id", id));
}

export async function deleteComment(id: string): Promise<void> {
  await run(portal().from("client_comments").delete().eq("id", id));
}

export async function listContacts(status: ContactStatus | "todos"): Promise<Contact[]> {
  let q = portal()
    .from("contact_requests")
    .select("id,topic,name,phone,message,status,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "todos") q = q.eq("status", status);
  return run<Contact[]>(q);
}

export async function setContactStatus(id: string, status: ContactStatus): Promise<void> {
  await run(portal().from("contact_requests").update({ status }).eq("id", id));
}

export async function deleteContact(id: string): Promise<void> {
  await run(portal().from("contact_requests").delete().eq("id", id));
}
