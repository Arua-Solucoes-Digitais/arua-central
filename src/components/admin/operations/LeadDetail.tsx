// Um lead: dados, registro de contato, histórico e o roteiro preenchido com os dados dele.
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Copy, ExternalLink, MapPin, MessageCircle, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addLeadActivity, deleteLead, getLead, listSalesScript, saveLead } from "@/lib/api";
import {
  cityFromAddress,
  dateInDays,
  fillTemplate,
  formatDate,
  leadWhatsappUrl,
  STAGE_LABELS,
} from "@/lib/leads";
import {
  leadActivitySchema,
  leadSchema,
  type Lead,
  type LeadActivity,
  type LeadStage,
  type ScriptStep,
} from "@/lib/schemas";
import { SelectField, TextAreaField, TextField, zodErrors } from "../fields";
import { StageBadge } from "./LeadLists";

const STAGE_OPTIONS = Object.entries(STAGE_LABELS) as [string, string][];
const ACTIVITY_LABELS: Record<LeadActivity["kind"], string> = {
  note: "Anotação",
  call: "Ligação",
  whatsapp: "WhatsApp",
  visit: "Visita",
  email: "E-mail",
  stage: "Etapa",
};
const OPERATOR_NAME_KEY = "arua:operator-name";

export function LeadForm({
  lead,
  onCancel,
  onSaved,
}: {
  lead: Lead | null;
  onCancel: () => void;
  onSaved: (id: string) => Promise<void> | void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = leadSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setErrors(zodErrors(parsed.error.issues));
    setErrors({});
    setFormError("");
    setSaving(true);
    try {
      const result = await saveLead({ data: { ...parsed.data, id: lead?.id ?? null } });
      if (!result.ok) return setErrors({ [result.field]: result.message });
      await onSaved("id" in result && typeof result.id === "string" ? result.id : (lead?.id ?? ""));
    } catch {
      setFormError("Não foi possível salvar. Confira os campos e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const common = { prefix: "lead", errors };
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-4 rounded-xl border border-border bg-secondary p-5"
    >
      <h3 className="text-lg font-semibold text-primary">{lead ? "Dados do lead" : "Novo lead"}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          {...common}
          name="name"
          label="Nome do negócio *"
          value={lead?.name ?? ""}
          maxLength={200}
        />
        <TextField
          {...common}
          name="contact_name"
          label="Responsável"
          value={lead?.contact_name ?? ""}
          maxLength={100}
          hint="Quem decide. Entra no roteiro como {{responsavel}}."
        />
        <TextField
          {...common}
          name="phone"
          label="Telefone"
          value={lead?.phone ?? ""}
          maxLength={40}
          inputMode="tel"
        />
        <TextField
          {...common}
          name="category"
          label="Tipo de negócio"
          value={lead?.category ?? ""}
          maxLength={120}
        />
      </div>
      <TextField
        {...common}
        name="address"
        label="Endereço"
        value={lead?.address ?? ""}
        maxLength={300}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          {...common}
          name="stage"
          label="Etapa"
          value={lead?.stage ?? "new"}
          options={STAGE_OPTIONS}
        />
        <TextField
          {...common}
          name="next_follow_up"
          label="Próximo contato"
          type="date"
          value={lead?.next_follow_up ?? ""}
        />
      </div>
      <TextAreaField
        {...common}
        name="notes"
        label="Observações"
        value={lead?.notes ?? ""}
        maxLength={2000}
        rows={3}
      />
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Salvando..." : "Salvar"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function ActivityForm({ lead, onSaved }: { lead: Lead; onSaved: () => Promise<void> }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [nextDate, setNextDate] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = leadActivitySchema.safeParse({
      ...Object.fromEntries(new FormData(form)),
      lead_id: lead.id,
      next_follow_up: nextDate,
    });
    if (!parsed.success) return setErrors(zodErrors(parsed.error.issues));
    setErrors({});
    setFormError("");
    setSaving(true);
    try {
      const result = await addLeadActivity({ data: parsed.data });
      if (!result.ok) return setErrors({ [result.field]: result.message });
      form.reset();
      setNextDate("");
      await onSaved();
    } catch {
      setFormError("Não foi possível registrar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-4 rounded-xl border border-border bg-card p-5"
    >
      <h3 className="text-lg font-semibold text-primary">Registrar contato</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          prefix="activity"
          errors={errors}
          name="kind"
          label="Como foi"
          value="whatsapp"
          options={Object.entries(ACTIVITY_LABELS).filter(([k]) => k !== "stage")}
        />
        <SelectField
          prefix="activity"
          errors={errors}
          name="stage"
          label="Nova etapa"
          value=""
          options={[["", "Manter a etapa atual"], ...STAGE_OPTIONS]}
          hint={'O primeiro contato muda "Novo" para "Contatado" sozinho.'}
        />
      </div>
      <TextAreaField
        prefix="activity"
        errors={errors}
        name="content"
        label="O que aconteceu *"
        value=""
        maxLength={2000}
        rows={3}
        hint="Exemplo: falei com a dona, pediu para voltar depois do almoço."
      />
      <div className="grid gap-1.5">
        <Label htmlFor="activity-next">Próximo contato</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="activity-next"
            type="date"
            className="w-auto"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
          />
          {[2, 5, 10].map((days) => (
            <Button
              key={days}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNextDate(dateInDays(days))}
            >
              +{days} dias
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Em branco, a data atual{" "}
          {lead.next_follow_up ? `(${formatDate(lead.next_follow_up)})` : "(nenhuma)"} continua.
        </p>
      </div>
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={saving} className="justify-self-start">
        {saving ? "Registrando..." : "Registrar"}
      </Button>
    </form>
  );
}

function History({ activities }: { activities: LeadActivity[] }) {
  const describe = (a: LeadActivity) => {
    if (a.kind !== "stage") return a.content;
    const [from, to] = a.content.split(" -> ") as [LeadStage, LeadStage];
    return `Etapa: ${STAGE_LABELS[from] ?? from} para ${STAGE_LABELS[to] ?? to}`;
  };
  return (
    <section aria-labelledby="lead-history-title" className="space-y-3">
      <h3 id="lead-history-title" className="text-lg font-semibold text-primary">
        Histórico
      </h3>
      {activities.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum contato registrado ainda.</p>
      ) : (
        <ol className="space-y-3">
          {activities.map((a) => (
            <li key={a.id} className="rounded-xl border border-border bg-card p-4 text-sm">
              <p className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-semibold text-primary">{ACTIVITY_LABELS[a.kind]}</span>
                <time>{new Date(a.created_at).toLocaleString("pt-BR")}</time>
              </p>
              <p className="mt-1 whitespace-pre-wrap">{describe(a)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ScriptView({ lead, steps }: { lead: Lead; steps: ScriptStep[] }) {
  const [operator, setOperator] = useState("");
  const [copied, setCopied] = useState("");
  useEffect(() => {
    setOperator(window.localStorage.getItem(OPERATOR_NAME_KEY) ?? "");
  }, []);
  function changeOperator(value: string) {
    setOperator(value);
    window.localStorage.setItem(OPERATOR_NAME_KEY, value);
  }

  const context = {
    empresa: lead.name,
    categoria: lead.category.toLowerCase(),
    cidade: cityFromAddress(lead.address) || lead.region,
    responsavel: lead.contact_name,
    meu_nome: operator,
  };
  const blocked = lead.stage === "do_not_contact";

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setCopied("");
    }
  }

  return (
    <section aria-labelledby="lead-script-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id="lead-script-title" className="text-lg font-semibold text-primary">
          Roteiro para {lead.name}
        </h3>
        <div className="grid gap-1.5">
          <Label htmlFor="operator-name">Seu nome no roteiro</Label>
          <Input
            id="operator-name"
            value={operator}
            maxLength={60}
            onChange={(e) => changeOperator(e.target.value)}
            placeholder="Carlos"
          />
        </div>
      </div>
      {blocked && (
        <p role="note" className="rounded-xl border border-destructive p-4 text-sm">
          Este negócio pediu para não ser contatado. As mensagens ficam bloqueadas.
        </p>
      )}
      {steps.length === 0 && (
        <p className="text-sm text-muted-foreground">
          O roteiro está vazio. Escreva as etapas na aba Roteiro.
        </p>
      )}
      <ol className="space-y-3">
        {steps.map((step) => {
          const text = fillTemplate(step.body, context);
          const whatsapp = step.kind === "message" ? leadWhatsappUrl(lead.phone, text) : "";
          return (
            <li
              key={step.id}
              className={`rounded-xl border p-4 ${step.kind === "message" ? "border-accent bg-card" : "border-border bg-background"}`}
            >
              <p className="font-semibold text-primary">{step.title}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm">{text}</p>
              {step.kind === "message" && !blocked && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => void copy(step.id, text)}>
                    <Copy aria-hidden="true" /> {copied === step.id ? "Copiado" : "Copiar"}
                  </Button>
                  {whatsapp && (
                    <Button asChild size="sm">
                      <a href={whatsapp} target="_blank" rel="noreferrer noopener">
                        <MessageCircle aria-hidden="true" /> Abrir no WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted-foreground">
        O WhatsApp abre com o texto pronto e você envia. Depois, registre o contato acima.
      </p>
    </section>
  );
}

export function LeadDetail({
  id,
  onBack,
  onChanged,
}: {
  id: string;
  onBack: () => void;
  onChanged: () => Promise<void>;
}) {
  const [lead, setLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [steps, setSteps] = useState<ScriptStep[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const [data, script] = await Promise.all([getLead({ data: { id } }), listSalesScript()]);
      setLead(data.lead);
      setActivities(data.activities);
      setSteps(script);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function refresh(message: string) {
    setNotice(message);
    await Promise.all([load(), onChanged()]);
  }

  async function remove() {
    try {
      await deleteLead({ data: { id } });
      await onChanged();
      onBack();
    } catch {
      setNotice("Não foi possível excluir. Tente novamente.");
    }
  }

  return (
    <div className="space-y-6">
      <Button variant="outline" size="sm" onClick={onBack}>
        <ArrowLeft aria-hidden="true" /> Voltar
      </Button>
      {state === "loading" && <p>Carregando...</p>}
      {state === "error" && (
        <div role="alert">
          <p className="text-destructive">Não foi possível carregar o lead.</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {state === "ready" && lead && (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-6">
            <div className="min-w-0 flex-1 basis-64 space-y-1">
              <h2 className="text-2xl font-bold text-primary">
                {lead.name} <StageBadge stage={lead.stage} />
              </h2>
              <p className="text-sm text-muted-foreground">
                {[lead.category, lead.address].filter(Boolean).join(" · ")}
              </p>
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {lead.phone && <span>{lead.phone}</span>}
                {lead.maps_url && (
                  <a
                    href={lead.maps_url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-accent underline"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Ver no Maps
                  </a>
                )}
                {lead.website && (
                  <a
                    href={lead.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-accent underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Link atual
                  </a>
                )}
              </p>
              {lead.next_follow_up && (
                <p className="text-sm font-medium">
                  Próximo contato: {formatDate(lead.next_follow_up)}
                </p>
              )}
              {lead.notes && (
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{lead.notes}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
                {editing ? "Fechar edição" : "Editar dados"}
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" aria-label={`Excluir o lead ${lead.name}`}>
                    <Trash2 aria-hidden="true" /> Excluir
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Excluir o lead {lead.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      O lead e todo o histórico de contatos saem do painel. Para só parar de
                      contatar, prefira mudar a etapa para "Não contatar".
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void remove()}>Excluir</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </header>
          {notice && (
            <p role="status" className="text-sm font-medium text-primary">
              {notice}
            </p>
          )}
          {editing && (
            <LeadForm
              lead={lead}
              onCancel={() => setEditing(false)}
              onSaved={async () => {
                setEditing(false);
                await refresh("Dados salvos.");
              }}
            />
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              <ActivityForm lead={lead} onSaved={() => refresh("Contato registrado.")} />
              <History activities={activities} />
            </div>
            <ScriptView lead={lead} steps={steps} />
          </div>
        </>
      )}
    </div>
  );
}
