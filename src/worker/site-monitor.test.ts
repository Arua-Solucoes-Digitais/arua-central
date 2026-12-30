import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "./rpc";
import { checkSite, checkSites } from "./site-monitor";

const site = { site_id: "s1", url: "https://loja.exemplo" };
const env = {
  SUPABASE_URL: "https://banco.invalid",
  SUPABASE_PUBLISHABLE_KEY: "publica",
  NOTICE_KEY: "chave",
} as Env;

describe("verificação de site", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [200, true],
    [401, true],
    [403, true],
    [429, true],
    [404, false],
    [500, false],
    [503, false],
  ])("resposta %i conta como no ar: %s", async (status, ok) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("x", { status })));
    expect(await checkSite(site)).toMatchObject({ site_id: "s1", ok, http_status: status });
  });

  it("separa demora de falha de conexão, sem guardar detalhe técnico", async () => {
    const slow = Object.assign(new Error("x"), { name: "TimeoutError" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(slow).mockRejectedValueOnce(new Error("ip")),
    );
    expect(await checkSite(site)).toMatchObject({ ok: false, error: "demorou demais" });
    expect(await checkSite(site)).toMatchObject({ ok: false, error: "não conectou" });
  });

  it("verifica no máximo 5 de cada vez e grava todos juntos", async () => {
    let open = 0;
    let most = 0;
    let recorded: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.endsWith("claim_site_checks"))
        return Response.json(
          Array.from({ length: 12 }, (_, i) => ({
            site_id: `s${i}`,
            url: `https://s${i}.exemplo`,
          })),
        );
      if (url.endsWith("record_site_checks")) {
        recorded = (JSON.parse(String(init.body)) as { p_results: unknown[] }).p_results;
        return new Response(null, { status: 204 });
      }
      most = Math.max(most, ++open);
      await new Promise((r) => setTimeout(r, 5));
      open--;
      return new Response("ok");
    });
    expect(await checkSites(env)).toBe(12);
    expect(most).toBe(5);
    expect(recorded).toHaveLength(12);
  });

  it("sem sites, não grava nada", async () => {
    const f = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", f);
    expect(await checkSites(env)).toBe(0);
    expect(f).toHaveBeenCalledOnce();
  });
});
