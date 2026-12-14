// Lista de leads e painel de follow-up. Os dois abrem o mesmo detalhe do lead.
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  followUpBucket,
  formatDate,
  OPEN_STAGES,
  STAGE_LABELS,
  type FollowUpBucket,
} from "@/lib/leads";
import type { Lead, LeadStage } from "@/lib/schemas";
import { selectClass } from "../fields";

export function StageBadge({ stage }: { stage: LeadStage }) {
  const tone =
    stage === "won"
      ? "border-primary text-primary"
      : stage === "lost" || stage === "do_not_contact"
        ? "border-border text-muted-foreground"
        : "border-accent text-accent";
  return (
    <span className={`ml-1 rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}>
      {STAGE_LABELS[stage]}
    </span>
  );
}

function LeadRow({ lead, onOpen }: { lead: Lead; onOpen: (id: string) => void }) {
  const bucket = followUpBucket(lead.next_follow_up);
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold text-primary">
          {lead.name} <StageBadge stage={lead.stage} />
        </p>
        <p className="text-sm text-muted-foreground">
          {[lead.category, lead.region || lead.address, lead.phone].filter(Boolean).join(" · ")}
        </p>
        {lead.next_follow_up && (
          <p
            className={`mt-1 text-xs font-medium ${bucket === "overdue" ? "text-destructive" : "text-muted-foreground"}`}
          >
            Próximo contato: {formatDate(lead.next_follow_up)}
            {bucket === "overdue" ? " (atrasado)" : bucket === "today" ? " (hoje)" : ""}
          </p>
        )}
      </div>
      <Button variant="outline" size="sm" onClick={() => onOpen(lead.id)}>
        Abrir
      </Button>
    </li>
  );
}

export function LeadList({
  leads,
  onOpen,
  onCreate,
}: {
  leads: Lead[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const [stage, setStage] = useState<"open" | "all" | LeadStage>("open");
  const [text, setText] = useState("");
  const visible = useMemo(() => {
    const term = text.trim().toLowerCase();
    return leads.filter((lead) => {
      if (stage === "open" && !OPEN_STAGES.includes(lead.stage)) return false;
      if (stage !== "open" && stage !== "all" && lead.stage !== stage) return false;
      if (!term) return true;
      return [lead.name, lead.category, lead.region, lead.address, lead.phone]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [leads, stage, text]);

  return (
    <section aria-labelledby="lead-list-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="lead-list-title" className="text-2xl font-bold text-primary">
            Leads
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Negócios guardados da busca ou cadastrados à mão.
          </p>
        </div>
        <Button onClick={onCreate}>Novo lead</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="lead-filter-text">Procurar</Label>
          <Input
            id="lead-filter-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Nome, bairro, telefone..."
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="lead-filter-stage">Etapa</Label>
          <select
            id="lead-filter-stage"
            className={selectClass}
            value={stage}
            onChange={(e) => setStage(e.target.value as typeof stage)}
          >
            <option value="open">Em andamento</option>
            <option value="all">Todas</option>
            {Object.entries(STAGE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {visible.length} de {leads.length} leads.
      </p>
      {visible.length > 0 ? (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {visible.map((lead) => (
            <LeadRow key={lead.id} lead={lead} onOpen={onOpen} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">
          Nenhum lead aqui. Use a busca no Maps ou cadastre um à mão.
        </p>
      )}
    </section>
  );
}

const GROUPS: { bucket: FollowUpBucket; title: string; empty: string }[] = [
  { bucket: "overdue", title: "Atrasados", empty: "Nenhum contato atrasado." },
  { bucket: "today", title: "Para hoje", empty: "Nada marcado para hoje." },
  { bucket: "week", title: "Próximos 7 dias", empty: "Nada marcado para esta semana." },
  {
    bucket: "none",
    title: "Sem próximo passo",
    empty: "Todo lead em andamento tem data marcada.",
  },
];

export function FollowUpBoard({ leads, onOpen }: { leads: Lead[]; onOpen: (id: string) => void }) {
  const open = leads.filter((lead) => OPEN_STAGES.includes(lead.stage));
  const counts = Object.keys(STAGE_LABELS).map((stage) => ({
    stage: stage as LeadStage,
    total: leads.filter((lead) => lead.stage === stage).length,
  }));

  return (
    <section aria-labelledby="follow-up-title" className="space-y-6">
      <div>
        <h2 id="follow-up-title" className="text-2xl font-bold text-primary">
          Follow-up
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Quem precisa de contato agora. Ao registrar um contato, marque a próxima data.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {counts.map(({ stage, total }) => (
          <li key={stage} className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs text-muted-foreground">{STAGE_LABELS[stage]}</p>
            <p className="font-display text-2xl font-bold text-primary">{total}</p>
          </li>
        ))}
      </ul>
      {GROUPS.map(({ bucket, title, empty }) => {
        const items = open.filter((lead) => followUpBucket(lead.next_follow_up) === bucket);
        return (
          <div key={bucket} className="space-y-2">
            <h3
              className={`text-lg font-semibold ${bucket === "overdue" && items.length ? "text-destructive" : "text-primary"}`}
            >
              {title} ({items.length})
            </h3>
            {items.length > 0 ? (
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {items.map((lead) => (
                  <LeadRow key={lead.id} lead={lead} onOpen={onOpen} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{empty}</p>
            )}
          </div>
        );
      })}
    </section>
  );
}
