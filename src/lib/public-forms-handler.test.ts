// @vitest-environment node
// Edge Function dos formulários (supabase/functions/public-forms): nada chega ao banco sem origem certa, prova
// do Turnstile e limite por visitante.
import { describe, expect, it, vi } from "vitest";
import {
  createHandler,
  network,
  visitorCode,
} from "../../supabase/functions/public-forms/handler.ts";

const SITE = "https://aruasolucoes.com.br";
const TOKEN = "ab".repeat(32);
const SECRET = "segredo-do-turnstile";

type Reply = { status?: number; body?: unknown };
type Call = { url: string; method: string; headers: Record<string, string>; body: string };

function setup(replies: Record<string, Reply> = {}, secretKey = "sb_secret_teste") {
  const calls: Call[] = [];
  const table: Record<string, Reply> = {
    siteverify: { body: { success: true, action: "contact", hostname: "aruasolucoes.com.br" } },
    form_allowed: { body: true },
    submit_contact: { status: 204 },
    submit_comment: { status: 204 },
    request_access: { status: 204 },
    read_invite: { body: [{ email: "rita@padaria.com.br", company: "Padaria" }] },
    finish_invite: { body: true },
    users: { body: { id: "u1" } },
    ...replies,
  };
  const http = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method!,
      headers: init.headers as Record<string, string>,
      body: String(init.body ?? ""),
    });
    const name = Object.keys(table).find((k) => url.includes(k));
    const r = table[name!]!;
    return r.status === 204
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  const handle = createHandler(
    { url: "https://banco.test", secretKey, turnstileSecret: SECRET, origins: [SITE] },
    http as unknown as typeof fetch,
  );
  const send = async (body: unknown, headers: Record<string, string> = {}, method = "POST") => {
    const r = await handle(
      new Request("https://f.test/public-forms", {
        method,
        headers: { origin: SITE, "cf-connecting-ip": "200.1.2.3", ...headers },
        ...(method === "POST"
          ? { body: typeof body === "string" ? body : JSON.stringify(body) }
          : {}),
      }),
    );
    const raw = await r.text();
    return { status: r.status, headers: r.headers, body: raw ? JSON.parse(raw) : null, raw };
  };
  const called = (name: string) => calls.filter((c) => c.url.includes(name));
  return { send, calls, called };
}

const contact = {
  form: "contact",
  captcha: "prova",
  topic: "orcamento",
  name: "Ana",
  phone: "38999990000",
  message: "oi",
  consent: true,
};
const verified = (action: string) => ({
  siteverify: { body: { success: true, action, hostname: "aruasolucoes.com.br" } },
});
const register = { form: "register", captcha: "prova", token: TOKEN, password: "senha-bem-longa" };

describe("porta dos formulários", () => {
  it("grava o contato quando está tudo certo", async () => {
    const t = setup();
    const r = await t.send(contact);
    expect(r).toMatchObject({ status: 200, body: { ok: true } });
    expect(r.headers.get("access-control-allow-origin")).toBe(SITE);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(JSON.parse(t.called("submit_contact")[0]!.body)).toEqual({
      p_topic: "orcamento",
      p_name: "Ana",
      p_phone: "38999990000",
      p_message: "oi",
      p_consent: true,
    });
  });

  it.each(["https://aruasolucoes.com.br.invasor.com", "http://aruasolucoes.com.br", "null", ""])(
    "outra origem (%s) é recusada antes de tudo",
    async (origin) => {
      const t = setup();
      const r = await t.send(contact, { origin });
      expect(r.status).toBe(403);
      expect(r.headers.get("access-control-allow-origin")).toBeNull();
      expect(t.calls).toHaveLength(0);
    },
  );

  it("responde ao pré-voo e recusa GET", async () => {
    const t = setup();
    expect((await t.send(null, {}, "OPTIONS")).status).toBe(204);
    expect((await t.send(null, {}, "GET")).status).toBe(403);
  });

  it.each([
    ["texto que não é JSON", "{"],
    ["lista", "[]"],
    ["nulo", "null"],
    ["formulário desconhecido", { form: "admin", captcha: "x" }],
    ["corpo grande demais", { ...contact, message: "x".repeat(13_000) }],
  ])("corpo inválido: %s", async (_label, body) => {
    const t = setup();
    expect((await t.send(body)).status).toBe(400);
    expect(t.calls).toHaveLength(0);
  });

  it("campo-armadilha preenchido: finge que deu certo e não faz nada", async () => {
    const t = setup();
    expect(await t.send({ ...contact, website: "spam" })).toMatchObject({ status: 200 });
    expect(t.calls).toHaveLength(0);
  });

  it.each<[string, Reply]>([
    ["reprovada", { body: { success: false } }],
    [
      "de outro formulário",
      { body: { success: true, action: "comment", hostname: "aruasolucoes.com.br" } },
    ],
    ["de outro site", { body: { success: true, action: "contact", hostname: "localhost" } }],
    ["sem hostname", { body: { success: true, action: "contact" } }],
    ["com o Turnstile fora do ar", { status: 500, body: {} }],
  ])("prova %s: não chega ao banco", async (_label, siteverify) => {
    const t = setup({ siteverify });
    expect(await t.send(contact)).toMatchObject({ status: 403, body: { code: "captcha" } });
    expect(t.called("banco.test")).toHaveLength(0);
  });

  it("sem prova, nem pergunta ao Turnstile", async () => {
    const t = setup();
    expect((await t.send({ ...contact, captcha: "" })).status).toBe(403);
    expect(t.calls).toHaveLength(0);
  });

  it("visitante acima do limite não grava, e falha no contador também barra", async () => {
    const over = setup({ form_allowed: { body: false } });
    expect(await over.send(contact)).toMatchObject({ status: 429, body: { code: "limit" } });
    const broken = setup({ form_allowed: { status: 500, body: {} } });
    expect((await broken.send(contact)).status).toBe(500);
    for (const t of [over, broken]) expect(t.called("submit_contact")).toHaveLength(0);
  });

  it("o IP não vai para o banco nem para o Turnstile, só o código do dia", async () => {
    const t = setup();
    await t.send(contact);
    expect(t.calls.map((c) => c.url + c.body + JSON.stringify(c.headers)).join()).not.toContain(
      "200.1.2.3",
    );
    expect(JSON.parse(t.called("form_allowed")[0]!.body).p_visitor).toMatch(/^[0-9a-f]{64}$/);
    const code = (ip: string, day: string) => visitorCode(ip, SECRET, day);
    expect(await code("1.1.1.1", "2026-12-30")).toBe(await code("1.1.1.1", "2026-12-30"));
    expect(await code("1.1.1.1", "2026-12-30")).not.toBe(await code("1.1.1.2", "2026-12-30"));
    expect(await code("1.1.1.1", "2026-12-30")).not.toBe(await code("1.1.1.1", "2026-12-31"));
  });

  it("IPv6 conta pela rede da casa, não por endereço", () => {
    expect(network("2804:14C:1:2:aaaa::1")).toBe(network("2804:14c:1:2:bbbb:cc:dd:ee"));
    expect(network("2804:14c:1:3::1")).not.toBe(network("2804:14c:1:2::1"));
    expect(network("2804:14c::1")).toBe("2804:14c:0:0");
    expect(network("200.1.2.3")).toBe("200.1.2.3");
  });

  it("traduz os erros do banco sem repassar detalhe", async () => {
    for (const [pg, status, code] of [
      ["54000", 429, "limit"],
      ["22023", 400, "invalid"],
      ["42501", 500, "error"],
    ] as const) {
      const t = setup({
        submit_contact: { status: 400, body: { code: pg, message: "tabela secreta" } },
      });
      const r = await t.send(contact);
      expect(r).toMatchObject({ status, body: { code } });
      expect(r.raw).not.toContain("secreta");
    }
  });

  it("só uma chave antiga (JWT) vai também no Authorization", async () => {
    const modern = setup();
    await modern.send(contact);
    expect(modern.called("submit_contact")[0]!.headers).not.toHaveProperty("Authorization");
    const legacy = setup({}, "eyJ.antiga");
    await legacy.send(contact);
    expect(legacy.called("submit_contact")[0]!.headers["Authorization"]).toBe("Bearer eyJ.antiga");
  });
});

describe("cadastro por convite", () => {
  it("mostra o e-mail aprovado e manda ao banco só o hash do código", async () => {
    const t = setup();
    expect((await t.send({ form: "invite", token: TOKEN })).body).toEqual({
      email: "rita@padaria.com.br",
      company: "Padaria",
    });
    expect(t.calls.map((c) => c.body).join()).not.toContain(TOKEN);
  });

  it("convite desconhecido ou malformado", async () => {
    const t = setup({ read_invite: { body: [] } });
    expect((await t.send({ form: "invite", token: TOKEN })).status).toBe(410);
    expect((await t.send({ form: "invite", token: "x' or 1=1" })).status).toBe(410);
    expect(t.called("read_invite")).toHaveLength(1);
  });

  it("cria a conta com o e-mail do convite, nunca com o que o navegador mandar", async () => {
    const t = setup(verified("register"));
    expect(
      await t.send({ ...register, email: "invasor@mal.com", user_metadata: { role: "owner" } }),
    ).toMatchObject({ status: 200 });
    expect(JSON.parse(t.called("users")[0]!.body)).toEqual({
      email: "rita@padaria.com.br",
      password: "senha-bem-longa",
      email_confirm: true,
      user_metadata: { password_changed: true },
    });
    expect(JSON.parse(t.called("finish_invite")[0]!.body).p_user_id).toBe("u1");
    expect(t.calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("se o convite caiu no meio do caminho, apaga a conta recém-criada", async () => {
    const t = setup({ ...verified("register"), finish_invite: { body: false } });
    expect((await t.send(register)).status).toBe(410);
    expect(t.calls.at(-1)).toMatchObject({
      method: "DELETE",
      url: "https://banco.test/auth/v1/admin/users/u1",
    });
  });

  it.each<[string, Reply, number, string]>([
    ["já existe", { status: 422, body: { error_code: "email_exists" } }, 409, "exists"],
    ["senha fraca", { status: 422, body: { error_code: "weak_password" } }, 400, "invalid"],
    ["erro do serviço", { status: 500, body: {} }, 500, "error"],
  ])(
    "conta não criada (%s): não gasta o convite nem apaga nada",
    async (_l, users, status, code) => {
      const t = setup({ ...verified("register"), users });
      expect(await t.send(register)).toMatchObject({ status, body: { code } });
      expect(t.called("finish_invite")).toHaveLength(0);
      expect(t.calls.some((c) => c.method === "DELETE")).toBe(false);
    },
  );

  it("senha curta ou longa demais nem consulta o convite", async () => {
    const t = setup(verified("register"));
    for (const password of ["curta", "é".repeat(40)])
      expect((await t.send({ ...register, password })).status).toBe(400);
    expect(t.called("read_invite")).toHaveLength(0);
  });

  it("nunca escreve em log o que a pessoa enviou", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = setup({ ...verified("register"), read_invite: { status: 500, body: {} } });
    expect((await t.send(register)).status).toBe(500);
    expect(log.mock.calls.flat().join(" ")).toBe("public-forms: Error");
    log.mockRestore();
  });
});
