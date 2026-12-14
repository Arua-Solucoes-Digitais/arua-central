// Operação comercial: busca de leads no Google Maps, lista de leads, follow-up e roteiro.
// A chave do Google fica só no servidor (ARUA_GOOGLE_MAPS_API_KEY) e nunca chega ao navegador.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { classifyWebsite } from "../lib/leads.ts";
import type {
  ActionResult,
  Lead,
  LeadActivity,
  LeadActivityInput,
  LeadInput,
  LeadSearchInput,
  LeadSearchResult,
  PlaceLeadInput,
  PlaceResult,
  ScriptStep,
  ScriptStepInput,
} from "../lib/schemas.ts";
import { all, get, run, transaction } from "./db.ts";
import { audit } from "./store.ts";

const PLACES_URL = "https://places.googleapis.com/v1/places:searchText";
const SEARCH_TIMEOUT_MS = 15_000;
// Só os campos usados: o Google cobra pela faixa do campo mais caro pedido.
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.primaryTypeDisplayName",
  "places.businessStatus",
  "nextPageToken",
].join(",");

const placesResponse = z.object({
  places: z
    .array(
      z.object({
        id: z.string(),
        displayName: z.object({ text: z.string() }).optional(),
        formattedAddress: z.string().optional(),
        nationalPhoneNumber: z.string().optional(),
        internationalPhoneNumber: z.string().optional(),
        websiteUri: z.string().optional(),
        rating: z.number().optional(),
        userRatingCount: z.number().optional(),
        googleMapsUri: z.string().optional(),
        primaryTypeDisplayName: z.object({ text: z.string() }).optional(),
        businessStatus: z.string().optional(),
      }),
    )
    .default([]),
  nextPageToken: z.string().optional(),
});

export const MISSING_KEY_MESSAGE =
  "A busca no Maps não está configurada. Defina ARUA_GOOGLE_MAPS_API_KEY no ambiente do servidor (veja docs/OPERACAO.md).";

const clip = (value: string | undefined, max: number) => (value ?? "").trim().slice(0, max);

export async function searchPlaces(
  input: LeadSearchInput,
  fetcher: typeof fetch = fetch,
  apiKey = process.env["ARUA_GOOGLE_MAPS_API_KEY"],
): Promise<LeadSearchResult> {
  if (!apiKey) return { ok: false, message: MISSING_KEY_MESSAGE };
  let response: Response;
  try {
    response = await fetcher(PLACES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: `${input.category} em ${input.region}`,
        languageCode: "pt-BR",
        regionCode: "BR",
        pageSize: 20,
        ...(input.page_token ? { pageToken: input.page_token } : {}),
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, message: "O Google Maps não respondeu. Tente de novo em instantes." };
  }
  if (!response.ok) {
    // O detalhe vai para o log do servidor; a tela recebe uma explicação sem dados internos.
    console.error("Busca no Google Places falhou:", response.status, await response.text());
    const message =
      response.status === 403 || response.status === 401
        ? "O Google recusou a chave. Confira se a Places API (New) está ativada para ela."
        : response.status === 429
          ? "Limite de buscas do Google atingido. Tente mais tarde."
          : "A busca no Google Maps falhou. Tente de novo em instantes.";
    return { ok: false, message };
  }
  const parsed = placesResponse.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return { ok: false, message: "O Google devolveu uma resposta inesperada." };

  const places = parsed.data.places.filter(
    (p) => !p.businessStatus || p.businessStatus === "OPERATIONAL",
  );
  const known = knownPlaceIds(places.map((p) => p.id));
  return {
    ok: true,
    next_page_token: parsed.data.nextPageToken ?? null,
    places: places.map((p): PlaceResult => ({
      place_id: p.id,
      name: clip(p.displayName?.text, 200) || "Sem nome",
      category: clip(p.primaryTypeDisplayName?.text, 120),
      address: clip(p.formattedAddress, 300),
      phone: clip(p.nationalPhoneNumber ?? p.internationalPhoneNumber, 40),
      website: clip(p.websiteUri, 500),
      maps_url: clip(p.googleMapsUri, 500),
      rating: p.rating ?? null,
      rating_count: p.userRatingCount ?? null,
      presence: classifyWebsite(p.websiteUri),
      lead_id: known.get(p.id) ?? null,
    })),
  };
}

function knownPlaceIds(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = all<{ id: string; place_id: string }>(
    `select id, place_id from leads where place_id in (${ids.map(() => "?").join(", ")})`,
    ...ids,
  );
  return new Map(rows.map((r) => [r.place_id, r.id]));
}

const LEAD_COLUMNS = `leads.id, leads.place_id, leads.name, leads.category, leads.address, leads.phone,
  leads.website, leads.maps_url, leads.rating, leads.rating_count, leads.region, leads.contact_name,
  leads.stage, leads.next_follow_up, leads.notes, leads.created_at, leads.updated_at,
  (select max(created_at) from lead_activities where lead_id = leads.id) as last_activity_at`;

export function listLeads() {
  return all<Lead>(
    `select ${LEAD_COLUMNS} from leads
     order by next_follow_up is null, next_follow_up, updated_at desc`,
  );
}

function findLead(id: string) {
  const lead = get<Lead>(`select ${LEAD_COLUMNS} from leads where id = ?`, id);
  if (!lead) throw new Error("Lead não encontrado");
  return lead;
}

export function getLead(id: string) {
  return {
    lead: findLead(id),
    activities: all<LeadActivity>(
      `select id, kind, content, created_at from lead_activities
       where lead_id = ? order by created_at desc, rowid desc`,
      id,
    ),
  };
}

// Guardar o mesmo lugar duas vezes devolve o lead que já existe.
export function addLeadFromPlace(
  actorId: string,
  input: PlaceLeadInput,
): ActionResult<{ id: string; existed: boolean }> {
  return transaction(() => {
    const existing = get<{ id: string }>("select id from leads where place_id = ?", input.place_id);
    if (existing) return { ok: true, id: existing.id, existed: true };
    const id = randomUUID();
    run(
      `insert into leads (id, place_id, name, category, address, phone, website, maps_url,
         rating, rating_count, region, created_by)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.place_id,
      input.name,
      input.category,
      input.address,
      input.phone,
      input.website,
      input.maps_url,
      input.rating,
      input.rating_count,
      input.region,
      actorId,
    );
    audit(actorId, "lead.create", id, null, findLead(id));
    return { ok: true, id, existed: false };
  });
}

export function createLead(actorId: string, input: LeadInput): ActionResult<{ id: string }> {
  return transaction(() => {
    const id = randomUUID();
    run(
      `insert into leads (id, name, category, address, phone, contact_name, stage, next_follow_up,
         notes, created_by)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.name,
      input.category,
      input.address,
      input.phone,
      input.contact_name,
      input.stage,
      input.next_follow_up || null,
      input.notes,
      actorId,
    );
    audit(actorId, "lead.create", id, null, findLead(id));
    return { ok: true, id };
  });
}

function logStageChange(actorId: string, leadId: string, from: string, to: string) {
  if (from === to) return;
  run(
    "insert into lead_activities (id, lead_id, kind, content, created_by) values (?, ?, 'stage', ?, ?)",
    randomUUID(),
    leadId,
    `${from} -> ${to}`,
    actorId,
  );
}

export function updateLead(actorId: string, id: string, input: LeadInput): ActionResult {
  return transaction(() => {
    const before = findLead(id);
    // Quem pediu para não ser contatado não recebe nova data de follow-up.
    const nextFollowUp = input.stage === "do_not_contact" ? null : input.next_follow_up || null;
    run(
      `update leads set name = ?, category = ?, address = ?, phone = ?, contact_name = ?, stage = ?,
         next_follow_up = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       where id = ?`,
      input.name,
      input.category,
      input.address,
      input.phone,
      input.contact_name,
      input.stage,
      nextFollowUp,
      input.notes,
      id,
    );
    logStageChange(actorId, id, before.stage, input.stage);
    audit(actorId, "lead.update", id, before, findLead(id));
    return { ok: true };
  });
}

// Registra um contato e, de uma vez, a próxima data e a nova etapa.
export function addActivity(actorId: string, input: LeadActivityInput): ActionResult {
  return transaction(() => {
    const before = findLead(input.lead_id);
    run(
      "insert into lead_activities (id, lead_id, kind, content, created_by) values (?, ?, ?, ?, ?)",
      randomUUID(),
      input.lead_id,
      input.kind,
      input.content,
      actorId,
    );
    const stage = input.stage || before.stage;
    const firstContact = before.stage === "new" && !input.stage && input.kind !== "note";
    const nextStage = firstContact ? "contacted" : stage;
    const nextFollowUp =
      nextStage === "do_not_contact" ? null : input.next_follow_up || before.next_follow_up;
    run(
      `update leads set stage = ?, next_follow_up = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       where id = ?`,
      nextStage,
      nextFollowUp,
      input.lead_id,
    );
    logStageChange(actorId, input.lead_id, before.stage, nextStage);
    audit(actorId, "lead.activity", input.lead_id, before, findLead(input.lead_id));
    return { ok: true };
  });
}

export function deleteLead(actorId: string, id: string) {
  transaction(() => {
    const before = findLead(id);
    run("delete from leads where id = ?", id);
    audit(actorId, "lead.delete", id, before, null);
  });
}

// Roteiro
export function listScript() {
  return all<ScriptStep>(
    "select id, title, kind, body, sort_order from sales_scripts order by sort_order, created_at",
  );
}

export function saveScriptStep(
  actorId: string,
  id: string | null,
  input: ScriptStepInput,
): ActionResult<{ id: string }> {
  return transaction(() => {
    if (id) {
      const before = get<ScriptStep>("select * from sales_scripts where id = ?", id);
      if (!before) throw new Error("Etapa não encontrada");
      run(
        `update sales_scripts set title = ?, kind = ?, body = ?, sort_order = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         where id = ?`,
        input.title,
        input.kind,
        input.body,
        input.sort_order,
        id,
      );
      audit(actorId, "script.update", id, before, input);
      return { ok: true, id };
    }
    const newId = randomUUID();
    run(
      "insert into sales_scripts (id, title, kind, body, sort_order) values (?, ?, ?, ?, ?)",
      newId,
      input.title,
      input.kind,
      input.body,
      input.sort_order,
    );
    audit(actorId, "script.create", newId, null, input);
    return { ok: true, id: newId };
  });
}

export function deleteScriptStep(actorId: string, id: string) {
  transaction(() => {
    const before = get<ScriptStep>("select * from sales_scripts where id = ?", id);
    if (!before) throw new Error("Etapa não encontrada");
    run("delete from sales_scripts where id = ?", id);
    audit(actorId, "script.delete", id, before, null);
  });
}
