// Roteiro de abordagem: etapas de orientação e mensagens prontas, com campos do lead.
import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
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
import { deleteScriptStep, listSalesScript, saveScriptStep } from "@/lib/api";
import { SCRIPT_FIELDS } from "@/lib/leads";
import { scriptStepSchema, type ScriptStep } from "@/lib/schemas";
import { SelectField, TextAreaField, TextField, zodErrors } from "../fields";

const KIND_LABELS: Record<ScriptStep["kind"], string> = {
  guide: "Orientação",
  message: "Mensagem para enviar",
};

export function ScriptEditor() {
  const [steps, setSteps] = useState<ScriptStep[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setSteps(await listSalesScript());
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(step: ScriptStep) {
    try {
      await deleteScriptStep({ data: { id: step.id } });
      setNotice("Etapa excluída.");
      await load();
    } catch {
      setNotice("Não foi possível excluir. Tente novamente.");
    }
  }

  const current = steps.find((s) => s.id === editing) ?? null;
  const nextOrder = (steps.at(-1)?.sort_order ?? 0) + 10;

  return (
    <section aria-labelledby="script-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="script-title" className="text-2xl font-bold text-primary">
            Roteiro de abordagem
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Aparece em cada lead já preenchido. Campos disponíveis:{" "}
            {SCRIPT_FIELDS.map((f) => `{{${f}}}`).join(", ")}. Só prometa o que a Aruá entrega hoje.
          </p>
        </div>
        {editing === null && <Button onClick={() => setEditing("new")}>Nova etapa</Button>}
      </div>
      {notice && (
        <p role="status" className="text-sm font-medium text-primary">
          {notice}
        </p>
      )}
      {editing !== null && (
        <StepForm
          key={editing}
          step={current}
          defaultOrder={nextOrder}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice("Etapa salva.");
            await load();
          }}
        />
      )}
      {state === "loading" && <p>Carregando...</p>}
      {state === "error" && (
        <div role="alert">
          <p className="text-destructive">Não foi possível carregar o roteiro.</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {state === "ready" && (
        <ol className="space-y-3">
          {steps.map((step) => (
            <li key={step.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="font-semibold text-primary">
                  {step.title}
                  <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {KIND_LABELS[step.kind]}
                  </span>
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(step.id)}
                    aria-label={`Editar a etapa ${step.title}`}
                  >
                    <Pencil aria-hidden="true" /> Editar
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Excluir a etapa ${step.title}`}
                      >
                        <Trash2 aria-hidden="true" /> Excluir
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir a etapa “{step.title}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Ela sai do roteiro de todos os leads.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void remove(step)}>
                          Excluir
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function StepForm({
  step,
  defaultOrder,
  onCancel,
  onSaved,
}: {
  step: ScriptStep | null;
  defaultOrder: number;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = scriptStepSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setErrors(zodErrors(parsed.error.issues));
    setErrors({});
    setFormError("");
    setSaving(true);
    try {
      const result = await saveScriptStep({ data: { ...parsed.data, id: step?.id ?? null } });
      if (!result.ok) return setErrors({ [result.field]: result.message });
      await onSaved();
    } catch {
      setFormError("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const common = { prefix: "script", errors };
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-4 rounded-xl border border-border bg-secondary p-5"
    >
      <h3 className="text-lg font-semibold text-primary">{step ? "Editar etapa" : "Nova etapa"}</h3>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <TextField
          {...common}
          name="title"
          label="Título *"
          value={step?.title ?? ""}
          maxLength={100}
        />
        <SelectField
          {...common}
          name="kind"
          label="Tipo"
          value={step?.kind ?? "guide"}
          options={Object.entries(KIND_LABELS) as [string, string][]}
        />
        <TextField
          {...common}
          name="sort_order"
          label="Ordem"
          type="number"
          value={step?.sort_order ?? defaultOrder}
        />
      </div>
      <TextAreaField
        {...common}
        name="body"
        label="Texto *"
        value={step?.body ?? ""}
        maxLength={4000}
        rows={8}
        hint="Mensagens ganham os botões Copiar e Abrir no WhatsApp em cada lead."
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
