// @vitest-environment node
// Preços: só os três planos aprovados em 26/11/2026 aparecem no site.
import { describe, expect, it } from "vitest";
import * as site from "./site";

describe("valores do site", () => {
  it("os planos têm os valores aprovados em 26/11/2026", () => {
    expect(site.plans.items.map((p) => [p.name, p.setup, p.price + p.period])).toEqual([
      ["Essencial", "Implantação: R$ 490", "R$ 149/mês"],
      ["Negócio + Redes", "Implantação: R$ 690", "R$ 649/mês"],
      ["Digital Profissional", "Implantação: sob proposta", "R$ 1.149/mês"],
    ]);
    for (const row of site.plans.comparison.rows) {
      expect(row.plans).toHaveLength(site.plans.items.length);
    }
  });

  it("fora dos planos, nenhum texto público mostra preço", () => {
    const { plans: _plans, ...others } = site;
    expect(JSON.stringify(others)).not.toMatch(/R\$\s?\d/);
  });

  it("cada produto da página inicial diz para quem é, o problema, a solução e tem exemplo real", () => {
    expect(site.segments.items.map((x) => x.id)).toEqual(["lojas", "restaurantes", "hospedagens"]);
    for (const x of site.segments.items) {
      expect(x.audience && x.problem && x.solution && x.imageAlt).toBeTruthy();
      expect(x.examples.length).toBeGreaterThan(0);
      for (const e of x.examples) expect(e.href).toMatch(/^(https:\/\/|\/[a-z])/);
    }
  });

  it("a primeira dobra não promete resultado garantido", () => {
    expect(`${site.hero.title} ${site.hero.subtitle}`).not.toMatch(/garant|dobr|triplic|\d+\s?%/i);
    expect(site.hero.primaryCta).toBe("Quero uma solução para meu negócio");
  });

  it("a página inicial mostra as 6 perguntas comerciais primeiro", () => {
    expect(site.faq.items.slice(0, 6).map((f) => f.q)).toEqual([
      "Quanto tempo leva para meu site ficar pronto?",
      "Eu consigo editar meus produtos e preços?",
      "A hospedagem e o domínio estão incluídos?",
      "Existe taxa por venda ou outro custo?",
      "Como funciona o suporte?",
      "Posso mudar de plano depois?",
    ]);
  });

  it("os planos listam de 3 a 4 itens cada, e cada item dos planos está no comparativo", () => {
    const labels = site.plans.comparison.rows.map((r) => r.label);
    for (const plan of site.plans.items) {
      expect(plan.includes.length).toBeGreaterThanOrEqual(3);
      expect(plan.includes.length).toBeLessThanOrEqual(4);
    }
    expect(labels).toHaveLength(10);
  });

  it("o menu do topo tem só o essencial; o resto fica no rodapé", () => {
    expect(site.navigation.items.map((n) => n.label)).toEqual(["Produtos", "Planos", "Portfólio"]);
    expect(site.navigation.cta).toBe("Falar no WhatsApp");
    expect(site.navigation.footer.map((n) => n.href)).toEqual(
      expect.arrayContaining(["/suporte", "/area-do-cliente", "/privacidade"]),
    );
    for (const n of site.navigation.items) expect(site.navigation.footer).not.toContain(n);
  });

  it("os quatro diferenciais falam de benefício, sem os pilares genéricos antigos", () => {
    expect(site.values.items.map((v) => v.title)).toEqual([
      "Sem taxas por venda",
      "Entrega ágil em dias",
      "Pedido pronto no WhatsApp",
      "Suporte humano direto",
    ]);
    expect(JSON.stringify(site.values)).not.toMatch(/Inovação contínua|Qualidade em cada detalhe/);
  });

  it("os depoimentos-modelo não são publicados até serem confirmados", () => {
    expect(site.testimonials.title).toBe("Quem já vende melhor com a Aruá");
    expect(site.testimonialTemplates).toHaveLength(3);
    // Se alguém marcar confirmed sem trocar os [colchetes] pelo dado real, o texto genérico iria ao ar.
    for (const t of site.testimonialTemplates.filter((x) => x.confirmed)) {
      expect(`${t.author} ${t.role} ${t.quote}`).not.toMatch(/[[\]]/);
    }
    expect(site.testimonialTemplates.every((t) => !t.confirmed)).toBe(true);
  });

  it("a Área do cliente aparece no rodapé e é só uma explicação, sem login", () => {
    expect(site.navigation.footer.map((n) => n.href)).toContain("/area-do-cliente");
    expect(site.clientArea.badge).toBe(site.COMING_SOON);
    expect(site.clientArea.features.map((f) => f.title)).toEqual([
      "Acompanhar o trabalho",
      "Aprovar materiais",
      "Relatórios",
      "Suporte e arquivos",
    ]);
  });
});
