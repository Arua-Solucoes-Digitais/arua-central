// Pedido de acesso e criação da senha pelo convite.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inviteMail, inviteUrl } from "@/lib/portal/api";
import { AccessPage } from "./AccessPage";

const TOKEN = "ab".repeat(32);
const reply = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const bodies = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)));

beforeEach(() => {
  window.turnstile = {
    render: (_, o) => {
      (o["callback"] as (t: string) => void)("prova");
      return "w";
    },
    reset: () => {},
    remove: () => {},
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("pedido de acesso", () => {
  const fill = () => {
    type("Seu nome", "Rita");
    type("Empresa", "Padaria");
    type("E-mail da empresa", "rita@padaria.com.br");
    type("Telefone com DDD", "(38) 99999-0000");
  };

  it("exige os campos e a autorização antes de enviar", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    render(<AccessPage enabled />);
    await click("Enviar pedido");
    expect(screen.getByRole("alert")).toHaveTextContent("Informe o seu nome");
    fill();
    await click("Enviar pedido");
    expect(screen.getByRole("alert")).toHaveTextContent("Marque a autorização");
    expect(spy).not.toHaveBeenCalled();
  });

  it("envia uma vez e não promete prazo", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(() => reply({ ok: true }));
    render(<AccessPage enabled />);
    fill();
    await act(async () => void fireEvent.click(screen.getByRole("checkbox")));
    const send = screen.getByRole("button", { name: "Enviar pedido" });
    await act(async () => {
      fireEvent.click(send);
      fireEvent.click(send);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Se for aprovado");
    expect(bodies(spy)).toEqual([
      expect.objectContaining({ form: "access", captcha: "prova", email: "rita@padaria.com.br" }),
    ]);
  });

  it("sem os formulários ligados, leva ao WhatsApp", () => {
    render(<AccessPage enabled={false} />);
    expect(screen.getByRole("link", { name: "WhatsApp" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("convite", () => {
  const open = async () => {
    window.history.replaceState(null, "", `/cadastro#convite=${TOKEN}`);
    await act(async () => void render(<AccessPage enabled />));
  };

  it("tira o código do endereço, trava o e-mail e cria a senha", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((_, init) =>
        String(init!.body).includes('"invite"')
          ? reply({ email: "rita@padaria.com.br", company: "Padaria" })
          : reply({ ok: true }),
      );
    await open();
    expect(window.location.href).not.toContain(TOKEN);
    const email = screen.getByLabelText(/E-mail de acesso/);
    expect(email).toHaveValue("rita@padaria.com.br");
    expect(email).toHaveAttribute("readonly");
    type("Senha", "senha-bem-longa");
    type("Repita a senha", "outra-diferente");
    await click("Criar acesso");
    expect(screen.getByRole("alert")).toHaveTextContent("não são iguais");
    type("Repita a senha", "senha-bem-longa");
    await click("Criar acesso");
    expect(screen.getByRole("status")).toHaveTextContent("Pronto!");
    expect(bodies(spy).at(-1)).toEqual({
      form: "register",
      captcha: "prova",
      token: TOKEN,
      password: "senha-bem-longa",
    });
    expect(spy.mock.calls.map(([u]) => String(u)).join()).not.toContain(TOKEN);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("convite vencido explica o que fazer, sem mostrar o formulário", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => reply({ code: "invite" }, 410));
    await open();
    expect(screen.getByRole("alert")).toHaveTextContent("não vale mais");
    expect(screen.queryByLabelText("Senha")).toBeNull();
  });

  it("o endereço leva o código depois do # e o e-mail pronto não mistura campos", () => {
    const link = inviteUrl(TOKEN, "https://aruasolucoes.com.br");
    expect(new URL(link).pathname + new URL(link).search).toBe("/cadastro/");
    const mail = new URL(
      inviteMail({ name: "Rita&bcc=x@y.z", email: "rita@padaria.com.br" }, link),
    );
    expect(decodeURIComponent(mail.pathname)).toBe("rita@padaria.com.br");
    expect([...mail.searchParams.keys()]).toEqual(["subject", "body"]);
    expect(mail.searchParams.get("body")).toContain(link);
  });
});
