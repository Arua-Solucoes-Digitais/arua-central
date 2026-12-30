// Guarda o pedido de contato do site público no Supabase, só quando a pessoa autoriza.
// O envio passa por src/lib/public-forms.ts: o navegador não chama o banco direto.
import { FORMS_ENABLED } from "./public-forms";
import type { ContactTopic } from "./schemas";

// Sem as variáveis no build, o site não mostra a opção de guardar (e a privacidade diz isso).
export const CONTACT_STORAGE_ENABLED = FORMS_ENABLED;

export type StoredContact = {
  topic: ContactTopic;
  name: string;
  phone: string;
  message: string;
  /** Campo-armadilha: vazio para pessoas. */
  website: string;
};

export const phoneDigits = (value: string) => value.replace(/\D/g, "");

export function contactProblem(c: Pick<StoredContact, "name" | "phone">) {
  if (!c.name.trim()) return "name" as const;
  const digits = phoneDigits(c.phone).length;
  if (digits < 10 || digits > 15) return "phone" as const;
  return null;
}
