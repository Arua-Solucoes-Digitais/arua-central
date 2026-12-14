// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { all, closeDb, get, run } from "./db";
import * as leads from "./leads";

const place = {
  place_id: "ChIJ-padaria",
  name: "Padaria Sol",
  category: "Padaria",
  address: "R. Nova, 10 - Centro, Itajubá - MG, 37500-000, Brasil",
  phone: "(35) 99999-1234",
  website: "",
  maps_url: "https://maps.google.com/?cid=1",
  rating: 4.6,
  rating_count: 32,
  region: "Itajubá MG",
};

const lead = {
  name: "Oficina do Zé",
  category: "Oficina",
  address: "",
  phone: "",
  contact_name: "Zé",
  stage: "new" as const,
  next_follow_up: "",
  notes: "",
};

function fakeGoogle(body: unknown, status = 200) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  ) as unknown as typeof fetch;
}

beforeEach(() => {
  vi.stubEnv("ARUA_DB_PATH", ":memory:");
  run("insert into users (id, email, password_hash) values ('u1', 'admin@exemplo.com', 'x')");
});

afterEach(() => {
  closeDb();
  vi.unstubAllEnvs();
});

describe("busca no Maps", () => {
  it("não chama o Google sem chave configurada", async () => {
    const fetcher = fakeGoogle({});
    const result = await leads.searchPlaces(
      { category: "padaria", region: "Itajubá" },
      fetcher,
      "",
    );
    expect(result).toEqual({ ok: false, message: leads.MISSING_KEY_MESSAGE });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("classifica os sites, tira os fechados e marca quem já é lead", async () => {
    leads.addLeadFromPlace("u1", place);
    const fetcher = fakeGoogle({
      places: [
        { id: "ChIJ-padaria", displayName: { text: "Padaria Sol" } },
        {
          id: "ChIJ-insta",
          displayName: { text: "Salão Bela" },
          websiteUri: "https://instagram.com/salaobela",
          nationalPhoneNumber: "(35) 3622-0000",
          userRatingCount: 12,
        },
        { id: "ChIJ-site", displayName: { text: "Rede Grande" }, websiteUri: "https://rede.com" },
        {
          id: "ChIJ-fechado",
          displayName: { text: "Fechou" },
          businessStatus: "CLOSED_PERMANENTLY",
        },
      ],
      nextPageToken: "proxima",
    });
    const result = await leads.searchPlaces(
      { category: "padaria", region: "Itajubá" },
      fetcher,
      "chave-de-teste",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.next_page_token).toBe("proxima");
    expect(result.places.map((p) => [p.name, p.presence])).toEqual([
      ["Padaria Sol", "none"],
      ["Salão Bela", "social"],
      ["Rede Grande", "own"],
    ]);
    expect(result.places[0]?.lead_id).not.toBeNull();
    expect(result.places[1]?.lead_id).toBeNull();

    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Goog-Api-Key"]).toBe("chave-de-teste");
    expect(headers["X-Goog-FieldMask"]).toContain("places.websiteUri");
    expect(JSON.parse(String(init.body))).toMatchObject({ textQuery: "padaria em Itajubá" });
  });

  it("explica a recusa do Google sem expor a resposta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await leads.searchPlaces(
      { category: "padaria", region: "Itajubá" },
      fakeGoogle({ error: { message: "API key not valid" } }, 403),
      "chave",
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain("Places API (New)");
    expect(result.message).not.toContain("API key not valid");
  });
});

describe("leads e follow-up", () => {
  it("guarda o mesmo lugar uma vez só", () => {
    const first = leads.addLeadFromPlace("u1", place);
    const second = leads.addLeadFromPlace("u1", place);
    expect(first.ok && second.ok && first.id === second.id).toBe(true);
    expect(second.ok && second.existed).toBe(true);
    expect(all("select id from leads")).toHaveLength(1);
  });

  it("o primeiro contato muda Novo para Contatado e grava a próxima data", () => {
    const created = leads.createLead("u1", lead);
    if (!created.ok) throw new Error("lead não criado");
    leads.addActivity("u1", {
      lead_id: created.id,
      kind: "whatsapp",
      content: "Mandei a primeira mensagem",
      next_follow_up: "2026-12-16",
      stage: "",
    });
    const { lead: saved, activities } = leads.getLead(created.id);
    expect(saved.stage).toBe("contacted");
    expect(saved.next_follow_up).toBe("2026-12-16");
    expect(saved.last_activity_at).not.toBeNull();
    expect(activities.map((a) => a.kind).sort()).toEqual(["stage", "whatsapp"]);
  });

  it("quem pede para não ser contatado perde a data de follow-up", () => {
    const created = leads.createLead("u1", { ...lead, next_follow_up: "2026-12-20" });
    if (!created.ok) throw new Error("lead não criado");
    leads.addActivity("u1", {
      lead_id: created.id,
      kind: "call",
      content: "Pediu para não ligar mais",
      next_follow_up: "2026-12-30",
      stage: "do_not_contact",
    });
    expect(leads.getLead(created.id).lead).toMatchObject({
      stage: "do_not_contact",
      next_follow_up: null,
    });
    leads.updateLead("u1", created.id, {
      ...lead,
      stage: "do_not_contact",
      next_follow_up: "2027-01-05",
    });
    expect(leads.getLead(created.id).lead.next_follow_up).toBeNull();
  });

  it("registra alterações na auditoria e apaga o histórico junto com o lead", () => {
    const created = leads.createLead("u1", lead);
    if (!created.ok) throw new Error("lead não criado");
    leads.addActivity("u1", {
      lead_id: created.id,
      kind: "note",
      content: "Anotação",
      next_follow_up: "",
      stage: "",
    });
    leads.deleteLead("u1", created.id);
    expect(all("select id from lead_activities")).toHaveLength(0);
    const actions = all<{ action: string }>("select action from admin_audit_log").map(
      (r) => r.action,
    );
    expect(actions).toEqual(["lead.create", "lead.activity", "lead.delete"]);
  });

  it("recusa etapa inválida no banco", () => {
    expect(() =>
      run("insert into leads (id, name, stage) values ('x', 'Teste', 'qualquer')"),
    ).toThrow();
  });
});

describe("roteiro", () => {
  it("começa com o roteiro padrão, sem preço nem promessa do que não existe", () => {
    const steps = leads.listScript();
    expect(steps.length).toBeGreaterThanOrEqual(10);
    expect(steps.some((s) => s.kind === "message")).toBe(true);
    const text = steps.map((s) => s.body).join("\n");
    expect(text).not.toMatch(/R\$\s?\d/);
    expect(text).toContain("{{empresa}}");
  });

  it("cria, edita e exclui etapas", () => {
    const created = leads.saveScriptStep("u1", null, {
      title: "Extra",
      kind: "guide",
      body: "Texto",
      sort_order: 999,
    });
    if (!created.ok) throw new Error("etapa não criada");
    leads.saveScriptStep("u1", created.id, {
      title: "Extra 2",
      kind: "message",
      body: "Oi {{empresa}}",
      sort_order: 999,
    });
    expect(
      get<{ title: string }>("select title from sales_scripts where id = ?", created.id),
    ).toMatchObject({ title: "Extra 2" });
    leads.deleteScriptStep("u1", created.id);
    expect(get("select id from sales_scripts where id = ?", created.id)).toBeUndefined();
  });
});
