// Área de Operação comercial: buscar leads, acompanhar, fazer follow-up e seguir o roteiro.
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { listLeads } from "@/lib/api";
import { followUpBucket, OPEN_STAGES } from "@/lib/leads";
import type { Lead } from "@/lib/schemas";
import { LeadDetail, LeadForm } from "./LeadDetail";
import { FollowUpBoard, LeadList } from "./LeadLists";
import { LeadSearch } from "./LeadSearch";
import { ScriptEditor } from "./ScriptEditor";

type View = { kind: "tabs" } | { kind: "lead"; id: string } | { kind: "new" };

export function OperationsPanel() {
  const [tab, setTab] = useState("follow-up");
  const [view, setView] = useState<View>({ kind: "tabs" });
  const [leads, setLeads] = useState<Lead[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async () => {
    try {
      setLeads(await listLeads());
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openLead = (id: string) => setView({ kind: "lead", id });
  const pending = leads.filter(
    (l) =>
      OPEN_STAGES.includes(l.stage) &&
      ["overdue", "today"].includes(followUpBucket(l.next_follow_up)),
  ).length;

  // As abas ficam montadas (só ocultas) enquanto um lead está aberto: a busca não se perde.
  return (
    <>
      {view.kind === "lead" && (
        <LeadDetail
          id={view.id}
          onBack={() => {
            setView({ kind: "tabs" });
            void load();
          }}
          onChanged={load}
        />
      )}
      {view.kind === "new" && (
        <LeadForm
          lead={null}
          onCancel={() => setView({ kind: "tabs" })}
          onSaved={async (id) => {
            await load();
            setView(id ? { kind: "lead", id } : { kind: "tabs" });
          }}
        />
      )}
      <div className="rounded-2xl border border-border bg-card p-6" hidden={view.kind !== "tabs"}>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="follow-up">
              Follow-up{pending > 0 ? ` (${pending})` : ""}
            </TabsTrigger>
            <TabsTrigger value="leads">Leads</TabsTrigger>
            <TabsTrigger value="buscar">Buscar no Maps</TabsTrigger>
            <TabsTrigger value="roteiro">Roteiro</TabsTrigger>
          </TabsList>
          {state === "error" && (
            <div role="alert" className="mt-6">
              <p className="text-destructive">Não foi possível carregar os leads.</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => void load()}>
                Tentar novamente
              </Button>
            </div>
          )}
          <TabsContent value="follow-up" className="mt-6">
            {state === "loading" ? (
              <p>Carregando...</p>
            ) : (
              <FollowUpBoard leads={leads} onOpen={openLead} />
            )}
          </TabsContent>
          <TabsContent value="leads" className="mt-6">
            {state === "loading" ? (
              <p>Carregando...</p>
            ) : (
              <LeadList leads={leads} onOpen={openLead} onCreate={() => setView({ kind: "new" })} />
            )}
          </TabsContent>
          <TabsContent value="buscar" className="mt-6" forceMount hidden={tab !== "buscar"}>
            <LeadSearch
              onOpenLead={(id) => {
                void load();
                openLead(id);
              }}
            />
          </TabsContent>
          <TabsContent value="roteiro" className="mt-6">
            <ScriptEditor />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
