// Fonte única do link de WhatsApp da Aruá: o número vem de contactInfo (src/content/site.ts) e as mensagens
// prontas de whatsappMessages. Sem número cadastrado, os botões levam ao formulário de contato.
import { contactInfo, whatsappMessages } from "@/content/site";
import { withBase } from "./paths";
import { buildWhatsappUrl } from "./whatsapp";

const number = contactInfo.whatsapp.replace(/\D/g, "");

export const HAS_WHATSAPP = number !== "";

export function aruaWhatsapp(message: string = whatsappMessages.general) {
  return HAS_WHATSAPP ? buildWhatsappUrl(number, message) : withBase("/?assunto=orcamento#contato");
}

/** Atributos do link: o WhatsApp abre em outra aba; o formulário, na mesma página. */
export const whatsappLinkProps = HAS_WHATSAPP
  ? ({ target: "_blank", rel: "noopener noreferrer" } as const)
  : ({} as const);
