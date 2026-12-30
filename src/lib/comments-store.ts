// Comentários de clientes no site público, guardados no Supabase (ver supabase/migrations).
// O navegador só chama duas funções: submit_comment() grava como "pendente" e list_approved_comments()
// devolve os que o responsável aprovou. Nada mais é acessível. A chave "publishable" é pública.
import { CONTACT_STORAGE_ENABLED } from "./contact-store";

const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const COMMENTS_ENABLED = CONTACT_STORAGE_ENABLED;

export const COMMENT_LIMITS = { name: 100, company: 120, minComment: 10, maxComment: 600 } as const;

export type ApprovedComment = {
  id: string;
  name: string;
  company: string;
  comment: string;
};

export type NewComment = {
  name: string;
  company: string;
  comment: string;
  /** Campo-armadilha: vazio para pessoas. */
  website: string;
};

export function commentProblem(c: Pick<NewComment, "name" | "comment">) {
  if (!c.name.trim()) return "name" as const;
  const length = c.comment.trim().length;
  if (length < COMMENT_LIMITS.minComment || length > COMMENT_LIMITS.maxComment)
    return "comment" as const;
  return null;
}

const headers = { apikey: key, "Content-Type": "application/json" };

// Qualquer falha vira lista vazia: a seção continua funcionando, só sem comentários.
// Quem chama decide se há banco (COMMENTS_ENABLED): sem ele, nem se chama esta função.
export async function fetchApprovedComments(): Promise<ApprovedComment[]> {
  try {
    const response = await fetch(`${url}/rest/v1/rpc/list_approved_comments`, {
      method: "POST",
      headers,
      body: "{}",
    });
    if (!response.ok) return [];
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((r) => {
      const row = r as Partial<ApprovedComment>;
      return typeof row.id === "string" &&
        typeof row.name === "string" &&
        typeof row.comment === "string"
        ? [{ id: row.id, name: row.name, company: row.company ?? "", comment: row.comment }]
        : [];
    });
  } catch {
    return [];
  }
}

export type SubmitResult = "ok" | "limit" | "invalid" | "error";

export async function submitComment(c: NewComment): Promise<SubmitResult> {
  try {
    const response = await fetch(`${url}/rest/v1/rpc/submit_comment`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        p_name: c.name.trim(),
        p_company: c.company.trim(),
        p_comment: c.comment.trim(),
        p_consent: true,
        p_website: c.website,
      }),
    });
    if (response.ok) return "ok";
    const body = (await response.json().catch(() => ({}))) as { code?: string };
    if (body.code === "54000") return "limit";
    if (body.code === "22023") return "invalid";
    return "error";
  } catch {
    return "error";
  }
}
