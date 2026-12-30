import { afterEach, describe, expect, it, vi } from "vitest";
import worker, { buildMail, sendNotices, type Notice } from "./owner-notices";
import type { Env } from "./rpc";

const notice = (n: Partial<Notice> = {}): Notice => ({
  id: 1,
  kind: "novo",
  client: "Loja Exemplo",
  subject: "Trocar o banner",
  priority: "normal",
  ...n,
});

describe("texto do aviso", () => {
  it("um chamado: cliente e assunto no título", () => {
    const mail = buildMail([notice()]);
    expect(mail.subject).toBe("Chamado novo: Loja Exemplo - Trocar o banner");
    expect(mail.text).toContain("https://aruasolucoes.com.br/painel");
  });
  it("vários: um e-mail só, com o urgente primeiro", () => {
    const mail = buildMail([
      notice(),
      notice({ id: 2, kind: "resposta", subject: "Fora do ar", priority: "urgente" }),
    ]);
    expect(mail.subject).toBe("[URGENTE] 2 novidades na Área do cliente");
    expect(mail.text.split("\n")[0]).toBe(
      "- [URGENTE] Resposta do cliente: Loja Exemplo - Fora do ar",
    );
  });
  it("queda e volta de site têm título próprio", () => {
    const site = { subject: "Loja (https://loja.exemplo)" };
    expect(buildMail([notice({ ...site, kind: "queda", priority: "urgente" })]).subject).toBe(
      "[URGENTE] Site fora do ar: Loja Exemplo - Loja (https://loja.exemplo)",
    );
    expect(buildMail([notice({ ...site, kind: "volta" })]).subject).toMatch(/^Site voltou ao ar/);
  });
  it("quebra de linha no assunto não cria linhas no e-mail", () => {
    const mail = buildMail([notice({ subject: "Oi\r\nBcc: x@exemplo.invalid" })]);
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.text.split("\n")[0]).toContain("Oi Bcc: x@exemplo.invalid");
  });
});

describe("envio", () => {
  afterEach(() => vi.unstubAllGlobals());
  const setup = (notices: Notice[], send = vi.fn().mockResolvedValue({}), status = 200) => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        const name = url.split("/rpc/")[1] ?? "";
        calls.push(`${name} ${String(init.body)}`);
        return name === "claim_owner_notices"
          ? new Response(JSON.stringify(notices), { status })
          : new Response(null, { status: 204 });
      }),
    );
    const env: Env = {
      EMAIL: { send },
      SUPABASE_URL: "https://banco.invalid",
      SUPABASE_PUBLISHABLE_KEY: "publica",
      NOTICE_KEY: "chave",
      OWNER_EMAIL: "dono@exemplo.invalid",
    };
    return { env, calls, send };
  };

  it("fila vazia não envia nada", async () => {
    const { env, calls, send } = setup([]);
    expect(await sendNotices(env)).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });
  it("envia ao dono e depois confirma os mesmos avisos", async () => {
    const { env, calls, send } = setup([notice({ id: 7 }), notice({ id: 9 })]);
    expect(await sendNotices(env)).toBe(2);
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]?.[0].to).toBe("dono@exemplo.invalid");
    expect(calls[1]).toBe('confirm_owner_notices {"p_key":"chave","p_ids":[7,9]}');
  });
  it("se o e-mail falha, não confirma", async () => {
    const { env, calls } = setup([notice()], vi.fn().mockRejectedValue(new Error("falhou")));
    await expect(sendNotices(env)).rejects.toThrow("falhou");
    expect(calls).toHaveLength(1);
  });
  it("falha na verificação dos sites não segura os avisos, mas aparece como erro", async () => {
    const { env, send } = setup([notice()]);
    const original = fetch;
    vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
      url.endsWith("claim_site_checks")
        ? Promise.resolve(new Response(null, { status: 500 }))
        : original(url, init),
    );
    await expect(worker.scheduled(null, env)).rejects.toThrow("claim_site_checks: HTTP 500");
    expect(send).toHaveBeenCalledOnce();
  });
  it("erro do banco não envia e não expõe o corpo", async () => {
    const { env, send } = setup([notice()], undefined, 403);
    await expect(sendNotices(env)).rejects.toThrow("claim_owner_notices: HTTP 403");
    expect(send).not.toHaveBeenCalled();
  });
});
