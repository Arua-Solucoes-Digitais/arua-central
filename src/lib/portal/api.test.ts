import { describe, expect, it } from "vitest";
import {
  clientProblem,
  confirmCode,
  deleteBy,
  friendly,
  passwordProblem,
  returnProblem,
  siteProblem,
  ticketProblem,
  whatsappNumber,
  type ClientInput,
} from "./api";

const client: ClientInput = {
  name: "Loja Exemplo",
  contact_name: "",
  email: "",
  phone: "",
  plan: "essencial",
  status: "ativo",
};

describe("validação do painel", () => {
  it("aceita cliente só com nome e recusa nome vazio ou e-mail inválido", () => {
    expect(clientProblem(client)).toBeNull();
    expect(clientProblem({ ...client, name: "   " })).toMatch(/nome/);
    expect(clientProblem({ ...client, email: "sem-arroba" })).toMatch(/E-mail/);
    expect(clientProblem({ ...client, name: "a".repeat(121) })).toMatch(/120/);
  });

  it("só aceita site com https", () => {
    expect(siteProblem({ name: "Site", url: "https://exemplo.com.br" })).toBeNull();
    for (const url of [
      "http://exemplo.com.br",
      "javascript:alert(1)",
      "https://",
      "exemplo.com.br",
    ])
      expect(siteProblem({ name: "Site", url })).toMatch(/https/);
  });
});

describe("chamado do cliente", () => {
  const ticket = {
    subject: "Trocar foto",
    body: "A da capa",
    site_id: "",
    priority: "normal",
  } as const;
  it("exige assunto e mensagem dentro dos limites do banco", () => {
    expect(ticketProblem(ticket)).toBeNull();
    expect(ticketProblem({ ...ticket, subject: "  " })).toMatch(/assunto/);
    expect(ticketProblem({ ...ticket, subject: "a".repeat(151) })).toMatch(/150/);
    expect(ticketProblem({ ...ticket, body: " " })).toMatch(/precisa/);
    expect(ticketProblem({ ...ticket, body: "a".repeat(4001) })).toMatch(/4000/);
  });
});

describe("whatsappNumber", () => {
  it("põe o código do Brasil só quando falta", () => {
    expect(whatsappNumber("38999990000")).toBe("5538999990000");
    expect(whatsappNumber("(38) 3222-0000")).toBe("553832220000");
    expect(whatsappNumber("5538999990000")).toBe("5538999990000");
  });
});

describe("prazo para apagar", () => {
  it("soma 60 dias à data de saída", () => {
    expect(deleteBy("2026-12-30T15:00:00Z").toISOString()).toBe("2027-02-28T15:00:00.000Z");
  });
});

describe("troca de senha", () => {
  it("exige 10 caracteres, no máximo 72 bytes e a repetição igual", () => {
    expect(passwordProblem("a".repeat(9), "a".repeat(9))).toMatch(/10/);
    expect(passwordProblem("é".repeat(37), "é".repeat(37))).toMatch(/curta/);
    expect(passwordProblem("a".repeat(10), "b".repeat(10))).toMatch(/iguais/);
    expect(passwordProblem("a".repeat(10), "a".repeat(10))).toBeNull();
  });
});

describe("segundo fator", () => {
  it("recusa código fora do formato sem chamar o servidor", async () => {
    for (const code of ["", "12345", "1234567", "12a456"])
      await expect(confirmCode(code)).rejects.toThrow("Digite os 6 números do aplicativo.");
  });
});

describe("mensagens de erro", () => {
  it("traduz os códigos do banco", () => {
    expect(friendly({ code: "42501", message: "x" })).toMatch(/permissão/);
    expect(friendly({ code: "P0002", message: "conta não encontrada: crie primeiro" })).toMatch(
      /Supabase/,
    );
    expect(friendly({ code: "P0002", message: "cliente não encontrado" })).toBe(
      "Registro não encontrado.",
    );
  });

  it("não repassa detalhe técnico de erro desconhecido", () => {
    expect(friendly({ code: "XX000", message: "relation secreta" })).not.toContain("secreta");
    expect(friendly(null)).toMatch(/Tente de novo/);
  });
});

describe("volta do login social", () => {
  const at = (q: string) => returnProblem(`https://aruasolucoes.com.br/painel/${q}`);
  it("explica recusa e cancelamento", () => {
    expect(at("")).toBeNull();
    expect(at("?code=abc")).toBeNull();
    expect(at("?error=access_denied")).toBe("Login cancelado.");
    expect(
      at("?error=server_error&error_code=x&error_description=cadastro_nao_autorizado"),
    ).toMatch(/ainda não tem acesso/);
    expect(at("#error=server_error&error_description=cadastro_nao_autorizado")).toMatch(
      /ainda não tem acesso/,
    );
  });
  it("não mostra texto vindo da URL", () => {
    expect(at("?error=x&error_description=Ligue+para+0800")).not.toContain("0800");
  });
});
