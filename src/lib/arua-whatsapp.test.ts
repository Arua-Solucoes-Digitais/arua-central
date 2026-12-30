// @vitest-environment node
// Todos os botões de WhatsApp usam o mesmo número e mensagens bem codificadas.
import { describe, expect, it } from "vitest";
import { contactInfo, whatsappMessages } from "@/content/site";
import { aruaWhatsapp, whatsappLinkProps } from "./arua-whatsapp";

const textOf = (url: string) => new URL(url).searchParams.get("text");

describe("link de WhatsApp da Aruá", () => {
  it("usa o número cadastrado e abre em outra aba", () => {
    expect(aruaWhatsapp()).toMatch(new RegExp(`^https://wa\\.me/${contactInfo.whatsapp}\\?text=`));
    expect(whatsappLinkProps).toEqual({ target: "_blank", rel: "noopener noreferrer" });
  });

  it("leva a mensagem do plano, do produto e do segmento, com acentos e aspas codificados", () => {
    expect(textOf(aruaWhatsapp(whatsappMessages.plan("Negócio + Redes")))).toBe(
      "Olá! Vim pelo site da Aruá e tenho interesse no plano Negócio + Redes.",
    );
    const project = aruaWhatsapp(whatsappMessages.project('Loja "Prata" & Cia'));
    expect(project).not.toMatch(/[ "&]/);
    expect(textOf(project)).toBe(
      'Olá! Vi "Loja "Prata" & Cia" no site da Aruá e quero uma solução parecida.',
    );
    expect(textOf(aruaWhatsapp(whatsappMessages.segment("Pousada ou hospedagem")))).toContain(
      "Tenho pousada ou hospedagem",
    );
  });
});
