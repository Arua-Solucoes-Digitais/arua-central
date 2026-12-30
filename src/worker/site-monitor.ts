// Verificação dos sites dos clientes (fase 4). Quem decide queda e aviso é o banco (record_site_checks).
import { rpc, type Env } from "./rpc";

export type SiteResult = {
  site_id: string;
  ok: boolean;
  http_status: number | null;
  latency_ms: number;
  error: string | null;
};

const TIMEOUT_MS = 10_000;
const AT_ONCE = 5; // o Worker abre no máximo 6 conexões ao mesmo tempo

/** O servidor respondeu, mas recusou um robô ou pediu login: o site está de pé. */
const REFUSED = new Set([401, 403, 429]);

export async function checkSite(site: { site_id: string; url: string }): Promise<SiteResult> {
  const start = Date.now();
  const result = (ok: boolean, http_status: number | null, error: string | null): SiteResult => ({
    site_id: site.site_id,
    ok,
    http_status,
    latency_ms: Date.now() - start,
    error,
  });
  try {
    const r = await fetch(site.url, {
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "AruaMonitor/1.0 (+https://aruasolucoes.com.br)" },
    });
    await r.body?.cancel();
    return result(r.ok || REFUSED.has(r.status), r.status, null);
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    return result(false, null, timedOut ? "demorou demais" : "não conectou");
  }
}

export async function checkSites(env: Env): Promise<number> {
  const sites = (await (await rpc(env, "claim_site_checks", {})).json()) as {
    site_id: string;
    url: string;
  }[];
  const results: SiteResult[] = [];
  for (let i = 0; i < sites.length; i += AT_ONCE)
    results.push(...(await Promise.all(sites.slice(i, i + AT_ONCE).map(checkSite))));
  if (results.length) await rpc(env, "record_site_checks", { p_results: results });
  return results.length;
}
