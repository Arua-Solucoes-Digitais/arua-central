// Prospecção de leads: regras puras, usadas no painel (navegador) e no servidor.
import type { LeadStage } from "./schemas.ts";

// Como o negócio aparece na internet, a partir do campo "site" do Google Maps.
// "social" e "marketplace" contam como "sem site próprio": são os melhores leads para a Aruá.
export type WebPresence = "none" | "social" | "marketplace" | "own";

const SOCIAL_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "fb.me",
  "m.facebook.com",
  "tiktok.com",
  "linkedin.com",
  "x.com",
  "twitter.com",
  "youtube.com",
  "linktr.ee",
  "linktree.com",
  "beacons.ai",
  "bio.link",
  "wa.me",
  "whatsapp.com",
  "api.whatsapp.com",
  "t.me",
];

const MARKETPLACE_HOSTS = [
  "ifood.com.br",
  "aiqfome.com",
  "rappi.com.br",
  "goomer.app",
  "anota.ai",
  "booking.com",
  "airbnb.com",
  "airbnb.com.br",
  "tripadvisor.com",
  "tripadvisor.com.br",
  "mercadolivre.com.br",
  "olx.com.br",
  "sites.google.com",
  "business.site",
  "g.page",
];

function hostOf(uri: string) {
  try {
    return new URL(uri).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

const matches = (host: string, list: string[]) =>
  list.some((item) => host === item || host.endsWith(`.${item}`));

export function classifyWebsite(uri: string | null | undefined): WebPresence {
  const value = (uri ?? "").trim();
  if (!value) return "none";
  const host = hostOf(value);
  if (!host) return "none";
  if (matches(host, SOCIAL_HOSTS)) return "social";
  if (matches(host, MARKETPLACE_HOSTS)) return "marketplace";
  return "own";
}

export const WEB_PRESENCE_LABELS: Record<WebPresence, string> = {
  none: "Sem site",
  social: "Só rede social",
  marketplace: "Só plataforma de terceiros",
  own: "Tem site próprio",
};

export const STAGE_LABELS: Record<LeadStage, string> = {
  new: "Novo",
  contacted: "Contatado",
  interested: "Interessado",
  proposal: "Proposta enviada",
  won: "Fechado",
  lost: "Perdido",
  do_not_contact: "Não contatar",
};

// Etapas em que o lead ainda pede acompanhamento.
export const OPEN_STAGES: LeadStage[] = ["new", "contacted", "interested", "proposal"];

// Troca {{empresa}}, {{cidade}} e os outros campos pelos dados do lead.
// Campo vazio vira texto neutro, para a mensagem nunca sair com chaves soltas.
export type ScriptContext = {
  empresa: string;
  categoria: string;
  cidade: string;
  responsavel: string;
  meu_nome: string;
};

const FALLBACKS: ScriptContext = {
  empresa: "o seu negócio",
  categoria: "negócio",
  cidade: "sua cidade",
  responsavel: "tudo bem",
  meu_nome: "equipe Aruá",
};

export const SCRIPT_FIELDS = Object.keys(FALLBACKS) as (keyof ScriptContext)[];

export function fillTemplate(template: string, context: Partial<ScriptContext>) {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, key: string) => {
    if (!(key in FALLBACKS)) return whole;
    const field = key as keyof ScriptContext;
    const value = context[field]?.trim();
    return value || FALLBACKS[field];
  });
}

// Cidade a partir do endereço do Maps: "Rua X, 10 - Centro, Itajubá - MG, 37500-000, Brasil".
export function cityFromAddress(address: string) {
  const parts = address.split(",").map((part) => part.trim());
  const withState = parts.find((part) => /\s-\s[A-Z]{2}$/.test(part));
  return withState ? withState.replace(/\s-\s[A-Z]{2}$/, "") : "";
}

// Telefone do Maps para o link do WhatsApp. Números brasileiros sem DDI recebem 55.
export function whatsappDigits(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if (digits.length >= 12 && digits.length <= 15) return digits;
  return "";
}

// Abre a conversa com o texto pronto. O envio é sempre manual, por uma pessoa.
export function leadWhatsappUrl(phone: string, text: string) {
  const digits = whatsappDigits(phone);
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : "";
}

// Data local no formato AAAA-MM-DD, somando dias a hoje.
export function dateInDays(days: number, from = new Date()) {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type FollowUpBucket = "overdue" | "today" | "week" | "later" | "none";

export function followUpBucket(date: string | null, today = dateInDays(0)): FollowUpBucket {
  if (!date) return "none";
  if (date < today) return "overdue";
  if (date === today) return "today";
  const limit = dateInDays(7, new Date(`${today}T12:00:00`));
  return date <= limit ? "week" : "later";
}

export function formatDate(date: string | null) {
  if (!date) return "";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}
