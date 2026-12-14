// Busca de negócios no Google Maps, com filtro para quem ainda não tem site próprio.
import { useState } from "react";
import { ExternalLink, MapPin, Phone, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addLeadFromPlace, searchLeads } from "@/lib/api";
import { WEB_PRESENCE_LABELS } from "@/lib/leads";
import { leadSearchSchema, type PlaceResult } from "@/lib/schemas";
import { selectClass, zodErrors } from "../fields";

const CATEGORY_SUGGESTIONS = [
  "restaurante",
  "lanchonete",
  "pizzaria",
  "padaria",
  "confeitaria",
  "açougue",
  "salão de beleza",
  "barbearia",
  "clínica de estética",
  "pet shop",
  "oficina mecânica",
  "academia",
  "loja de roupas",
  "pousada",
  "distribuidora de bebidas",
];

type PresenceFilter = "no-site" | "none-only" | "all";

export function LeadSearch({ onOpenLead }: { onOpenLead: (id: string) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState<{ category: string; region: string } | null>(null);
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [presence, setPresence] = useState<PresenceFilter>("no-site");
  const [maxReviews, setMaxReviews] = useState("200");
  const [phoneOnly, setPhoneOnly] = useState(true);
  const [adding, setAdding] = useState(false);

  async function run(search: { category: string; region: string }, pageToken?: string) {
    setLoading(true);
    setMessage("");
    try {
      const result = await searchLeads({
        data: { ...search, ...(pageToken ? { page_token: pageToken } : {}) },
      });
      if (!result.ok) return setMessage(result.message);
      setPlaces((list) => (pageToken ? [...list, ...result.places] : result.places));
      setNextToken(result.next_page_token);
      setQuery(search);
    } catch {
      setMessage("Não foi possível buscar. Confira se você ainda está conectado e tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = leadSearchSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setErrors(zodErrors(parsed.error.issues));
    setErrors({});
    void run({ category: parsed.data.category, region: parsed.data.region });
  }

  const limit = Number(maxReviews);
  const visible = places.filter((p) => {
    if (presence === "no-site" && p.presence === "own") return false;
    if (presence === "none-only" && p.presence !== "none") return false;
    if (phoneOnly && !p.phone) return false;
    if (maxReviews !== "" && limit >= 0 && (p.rating_count ?? 0) > limit) return false;
    return true;
  });
  const notSaved = visible.filter((p) => !p.lead_id);

  async function save(place: PlaceResult) {
    const result = await addLeadFromPlace({
      data: {
        place_id: place.place_id,
        name: place.name,
        category: place.category,
        address: place.address,
        phone: place.phone,
        website: place.website,
        maps_url: place.maps_url,
        rating: place.rating,
        rating_count: place.rating_count,
        region: query?.region ?? "",
      },
    });
    if (!result.ok) throw new Error(result.message);
    setPlaces((list) =>
      list.map((p) => (p.place_id === place.place_id ? { ...p, lead_id: result.id } : p)),
    );
  }

  async function saveOne(place: PlaceResult) {
    setMessage("");
    try {
      await save(place);
    } catch {
      setMessage(`Não foi possível adicionar "${place.name}". Tente novamente.`);
    }
  }

  async function saveAll() {
    setAdding(true);
    setMessage("");
    let saved = 0;
    for (const place of notSaved) {
      try {
        await save(place);
        saved += 1;
      } catch {
        // Continua com os outros; o aviso no fim diz quantos entraram.
      }
    }
    setAdding(false);
    setMessage(`${saved} de ${notSaved.length} negócios adicionados aos leads.`);
  }

  return (
    <section aria-labelledby="lead-search-title" className="space-y-6">
      <div>
        <h2 id="lead-search-title" className="text-2xl font-bold text-primary">
          Buscar leads no Google Maps
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Procure um tipo de negócio numa região. A lista mostra primeiro quem não tem site próprio:
          sem site, só com rede social ou só em plataforma de terceiros. Cada busca é cobrada pelo
          Google na conta da Aruá.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        noValidate
        className="grid gap-4 rounded-xl border border-border bg-secondary p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <div className="grid gap-1.5">
          <Label htmlFor="lead-category">Tipo de negócio</Label>
          <Input
            id="lead-category"
            name="category"
            list="lead-category-options"
            placeholder="restaurante"
            maxLength={80}
            {...(errors["category"]
              ? { "aria-invalid": true, "aria-describedby": "lead-category-err" }
              : {})}
          />
          <datalist id="lead-category-options">
            {CATEGORY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {errors["category"] && (
            <p id="lead-category-err" className="text-sm text-destructive">
              {errors["category"]}
            </p>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="lead-region">Cidade ou bairro</Label>
          <Input
            id="lead-region"
            name="region"
            placeholder="Centro, Itajubá MG"
            maxLength={120}
            {...(errors["region"]
              ? { "aria-invalid": true, "aria-describedby": "lead-region-err" }
              : {})}
          />
          {errors["region"] && (
            <p id="lead-region-err" className="text-sm text-destructive">
              {errors["region"]}
            </p>
          )}
        </div>
        <Button type="submit" disabled={loading}>
          {loading && !nextToken ? "Buscando..." : "Buscar"}
        </Button>
      </form>

      {message && (
        <p role="status" className="rounded-xl border border-border bg-background p-4 text-sm">
          {message}
        </p>
      )}

      {query && (
        <div className="space-y-4">
          <fieldset className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
            <legend className="px-1 text-sm font-semibold text-primary">Filtros</legend>
            <div className="grid gap-1.5">
              <Label htmlFor="lead-presence">Presença na internet</Label>
              <select
                id="lead-presence"
                className={selectClass}
                value={presence}
                onChange={(e) => setPresence(e.target.value as PresenceFilter)}
              >
                <option value="no-site">Sem site próprio</option>
                <option value="none-only">Sem nenhum link</option>
                <option value="all">Todos</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="lead-max-reviews">Até quantas avaliações</Label>
              <Input
                id="lead-max-reviews"
                type="number"
                min={0}
                inputMode="numeric"
                value={maxReviews}
                onChange={(e) => setMaxReviews(e.target.value)}
                aria-describedby="lead-max-reviews-hint"
              />
              <p id="lead-max-reviews-hint" className="text-xs text-muted-foreground">
                Poucas avaliações costumam indicar um negócio pequeno. Em branco, sem limite.
              </p>
            </div>
            <label className="flex items-center gap-2 self-center text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={phoneOnly}
                onChange={(e) => setPhoneOnly(e.target.checked)}
              />
              Só com telefone
            </label>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {visible.length} de {places.length} negócios encontrados para “{query.category}” em{" "}
              {query.region}.
            </p>
            {notSaved.length > 0 && (
              <Button variant="outline" disabled={adding} onClick={() => void saveAll()}>
                <Plus aria-hidden="true" />
                {adding ? "Adicionando..." : `Adicionar os ${notSaved.length} aos leads`}
              </Button>
            )}
          </div>

          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {visible.map((p) => (
              <li key={p.place_id} className="flex flex-wrap items-start justify-between gap-4 p-4">
                <div className="min-w-0 flex-1 basis-64 space-y-1">
                  <p className="font-semibold text-primary">
                    {p.name}
                    <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {WEB_PRESENCE_LABELS[p.presence]}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[p.category, p.address].filter(Boolean).join(" · ")}
                  </p>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {p.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" /> {p.phone}
                      </span>
                    )}
                    {p.rating !== null && (
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        {p.rating.toLocaleString("pt-BR")} ({p.rating_count ?? 0} avaliações)
                      </span>
                    )}
                    {p.maps_url && (
                      <a
                        href={p.maps_url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-accent underline"
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Ver no Maps
                      </a>
                    )}
                    {p.website && (
                      <a
                        href={p.website}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-accent underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Link atual
                      </a>
                    )}
                  </p>
                </div>
                {p.lead_id ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => p.lead_id && onOpenLead(p.lead_id)}
                  >
                    Abrir lead
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => void saveOne(p)}
                    aria-label={`Adicionar ${p.name} aos leads`}
                  >
                    <Plus aria-hidden="true" /> Adicionar
                  </Button>
                )}
              </li>
            ))}
            {visible.length === 0 && (
              <li className="p-4 text-sm text-muted-foreground">
                Nenhum negócio passa nos filtros. Afrouxe os filtros ou carregue mais resultados.
              </li>
            )}
          </ul>

          {nextToken && (
            <Button variant="outline" disabled={loading} onClick={() => void run(query, nextToken)}>
              {loading ? "Carregando..." : "Carregar mais resultados"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
