// Envio dos formulários públicos para a Edge Function "public-forms" (supabase/functions/public-forms),
// que confere o Turnstile e os limites antes de falar com o banco. As chaves daqui são públicas.
import { IS_PUBLIC_SITE } from "./demo-mode";

const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
// Chave pública do widget (só vale em aruasolucoes.com.br e www). A secreta fica no Supabase.
export const TURNSTILE_SITEKEY = "0x4AAAAAAHKEUAqgwTtAdzc4";

/** Falta uma variável no build: nada é guardado e o contato segue só pelo WhatsApp. */
export const FORMS_ENABLED = IS_PUBLIC_SITE && url !== "" && key !== "";

export type FormName = "contact" | "comment" | "access" | "register";
const CODES = ["captcha", "limit", "invalid", "invite", "exists"] as const;
export type FormProblem = (typeof CODES)[number] | "error";
export type FormResult = { ok: true } | { ok: false; code: FormProblem };

async function post(body: Record<string, unknown>) {
  const response = await fetch(`${url}/functions/v1/public-forms`, {
    method: "POST",
    keepalive: true, // termina mesmo se a pessoa sair da página para o WhatsApp
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const code = CODES.find((c) => c === data["code"]) ?? "error";
  return { ok: response.ok, code: code as FormProblem, data };
}

export async function sendForm(
  form: FormName,
  fields: Record<string, unknown>,
  captcha: string,
): Promise<FormResult> {
  try {
    const { ok, code } = await post({ ...fields, form, captcha });
    return ok ? { ok } : { ok: false, code };
  } catch {
    return { ok: false, code: "error" };
  }
}

export type Invite = { email: string; company: string };

/** Confere o convite sem gastá-lo. */
export async function readInvite(token: string): Promise<Invite | FormProblem> {
  try {
    const { ok, code, data } = await post({ form: "invite", token });
    return ok ? { email: String(data["email"]), company: String(data["company"]) } : code;
  } catch {
    return "error";
  }
}
