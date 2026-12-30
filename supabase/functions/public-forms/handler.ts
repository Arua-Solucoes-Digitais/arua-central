// Porta única dos formulários públicos: contato, comentário, pedido de acesso e cadastro por convite.
// Ordem: origem → tamanho → campo-armadilha → Turnstile → limite por visitante → banco.
// Nada do que a pessoa envia é escrito em log, e as respostas nunca trazem detalhe interno.
export type Env = {
  url: string;
  secretKey: string;
  turnstileSecret: string;
  /** Endereços do site, sem barra no fim. */
  origins: string[];
};

type Body = Record<string, unknown>;
type Code = "captcha" | "limit" | "invalid" | "invite" | "exists" | "error";

const MAX_BYTES = 12_000;
const FORMS = ["contact", "comment", "access", "invite", "register"] as const;
type Form = (typeof FORMS)[number];

const text = (v: unknown) => (typeof v === "string" ? v : "");
const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytes = (s: string) => new TextEncoder().encode(s);
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", bytes(s)));

/** Código do visitante: muda todo dia e não dá para voltar ao IP sem a chave. */
export async function visitorCode(ip: string, secret: string, day: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, bytes(`visitante|${day}|${ip}`)));
}

/** Uma casa ou empresa com IPv6 tem milhões de endereços: conta a rede (/64), não o endereço. */
export function network(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head.split(":").filter(Boolean);
  const right = (tail ?? "").split(":").filter(Boolean);
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(zeros).fill("0"), ...right]
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}

export function createHandler(env: Env, http: typeof fetch = fetch) {
  const hostnames = new Set(env.origins.map((o) => new URL(o).hostname));

  const call = (path: string, method: string, body?: unknown) =>
    http(`${env.url}${path}`, {
      method,
      headers: {
        apikey: env.secretKey,
        // A chave antiga (JWT) também precisa ir no Authorization; a nova (sb_secret_) só no apikey.
        ...(env.secretKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${env.secretKey}` }),
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10_000),
    });
  const rpc = (name: string, args: Body) => call(`/rest/v1/rpc/${name}`, "POST", args);

  async function human(token: string, action: Form): Promise<boolean> {
    if (!token || token.length > 2048) return false;
    try {
      const r = await http("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: env.turnstileSecret,
          response: token,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) return false;
      const v = (await r.json()) as { success?: boolean; action?: string; hostname?: string };
      return v.success === true && v.action === action && hostnames.has(v.hostname ?? "");
    } catch {
      return false;
    }
  }

  async function saved(r: Response): Promise<Code | null> {
    if (r.ok) return null;
    const code = ((await r.json().catch(() => ({}))) as { code?: string }).code;
    return code === "54000" ? "limit" : code === "22023" ? "invalid" : "error";
  }

  async function readInvite(token: string) {
    if (!/^[0-9a-f]{64}$/.test(token)) return null;
    const hash = await sha256(token);
    const r = await rpc("read_invite", { p_token_hash: hash });
    if (!r.ok) throw new Error("read_invite");
    const row = ((await r.json()) as { email: string; company: string }[])[0];
    return row ? { ...row, hash } : null;
  }

  async function register(b: Body): Promise<Code | null> {
    const password = text(b["password"]);
    if (password.length < 10 || bytes(password).length > 72) return "invalid";
    const invite = await readInvite(text(b["token"]));
    if (!invite) return "invite";
    // O e-mail vem do convite aprovado, nunca do navegador.
    const created = await call("/auth/v1/admin/users", "POST", {
      email: invite.email,
      password,
      email_confirm: true,
      user_metadata: { password_changed: true },
    });
    const user = (await created.json().catch(() => ({}))) as {
      id?: string;
      code?: string;
      error_code?: string;
    };
    if (!created.ok || !user.id) {
      const code = user.error_code ?? user.code;
      return code === "email_exists" ? "exists" : code === "weak_password" ? "invalid" : "error";
    }
    const linked = await rpc("finish_invite", { p_token_hash: invite.hash, p_user_id: user.id })
      .then(async (r) => r.ok && (await r.json()) === true)
      .catch(() => false);
    if (linked) return null;
    // Convite cancelado ou vencido no meio do caminho: não deixa conta solta.
    await call(`/auth/v1/admin/users/${user.id}`, "DELETE");
    return "invite";
  }

  return async function handle(request: Request): Promise<Response> {
    const origin = request.headers.get("origin") ?? "";
    const allowed = env.origins.includes(origin);
    const headers = {
      ...(allowed ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "apikey, content-type",
      "Access-Control-Allow-Methods": "POST",
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
    };
    const reply = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers });
    const fail = (code: Code) =>
      reply(
        { captcha: 403, limit: 429, invalid: 400, invite: 410, exists: 409, error: 500 }[code],
        { code },
      );

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST" || !allowed) return reply(403, { code: "error" });

    try {
      if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return fail("invalid");
      const raw = await request.text();
      if (raw.length > MAX_BYTES) return fail("invalid");
      let b: Body;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
          return fail("invalid");
        b = parsed as Body;
      } catch {
        return fail("invalid");
      }
      const form = FORMS.find((f) => f === b["form"]);
      if (!form) return fail("invalid");
      if (text(b["website"])) return reply(200, { ok: true }); // robô: responde como se tivesse dado certo

      const ip = (
        request.headers.get("cf-connecting-ip") ??
        request.headers.get("x-forwarded-for")?.split(",")[0] ??
        ""
      ).trim();
      // Ler o convite não usa Turnstile: o código de 244 bits não dá para adivinhar.
      if (form !== "invite" && !(await human(text(b["captcha"]), form))) return fail("captcha");
      // Sem IP, todos caem no mesmo contador: limita demais em vez de não limitar.
      const allowedNow = await rpc("form_allowed", {
        p_form: form,
        p_visitor: await visitorCode(
          network(ip),
          env.turnstileSecret,
          new Date().toISOString().slice(0, 10),
        ),
      });
      if (!allowedNow.ok) return fail("error");
      if ((await allowedNow.json()) !== true) return fail("limit");

      if (form === "invite") {
        const invite = await readInvite(text(b["token"]));
        return invite
          ? reply(200, { email: invite.email, company: invite.company })
          : fail("invite");
      }
      const problem =
        form === "register"
          ? await register(b)
          : await saved(
              form === "contact"
                ? await rpc("submit_contact", {
                    p_topic: text(b["topic"]),
                    p_name: text(b["name"]),
                    p_phone: text(b["phone"]),
                    p_message: text(b["message"]),
                    p_consent: b["consent"] === true,
                  })
                : form === "comment"
                  ? await rpc("submit_comment", {
                      p_name: text(b["name"]),
                      p_company: text(b["company"]),
                      p_comment: text(b["comment"]),
                      p_consent: b["consent"] === true,
                    })
                  : await rpc("request_access", {
                      p_name: text(b["name"]),
                      p_company: text(b["company"]),
                      p_email: text(b["email"]),
                      p_phone: text(b["phone"]),
                      p_consent: b["consent"] === true,
                    }),
            );
      return problem ? fail(problem) : reply(200, { ok: true });
    } catch (e) {
      console.error("public-forms:", e instanceof Error ? e.name : "erro"); // só o tipo, sem dados
      return fail("error");
    }
  };
}
