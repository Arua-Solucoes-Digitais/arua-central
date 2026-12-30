import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "@/components/admin/fields";
import {
  LIMITS,
  TICKET_STATUS,
  listMessages,
  listTickets,
  replyTicket,
  setTicketStatus,
  type TicketStatus,
  type TicketSummary,
} from "@/lib/portal/api";
import { Empty, Feedback, StatusFilter } from "./ui";
import { messageOf, useLoad, when, useScrollIntoViewOnMobile } from "./use-load";

export function TicketsTab() {
  const [status, setStatus] = useState<TicketStatus | "todos">("aberto");
  // Guarda o chamado inteiro: ao responder, a situação muda e ele pode sair do filtro sem fechar a conversa.
  const [selected, setSelected] = useState<TicketSummary | null>(null);
  const tickets = useLoad(() => listTickets(status), status);
  const open = tickets.data?.find((t) => t.id === selected?.id) ?? selected;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section aria-labelledby="chamados-lista" className="grid content-start gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="chamados-lista" className="text-xl font-semibold text-primary">
            Chamados
          </h2>
          <StatusFilter
            label="Situação"
            value={status}
            options={TICKET_STATUS}
            onChange={setStatus}
          />
        </div>
        <Feedback error={tickets.error} />
        {tickets.loading && !tickets.data ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : tickets.data?.length ? (
          <ul className="grid gap-2">
            {tickets.data.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setSelected(t)}
                  aria-current={t.id === selected?.id ? "true" : undefined}
                  className="tap w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:bg-secondary aria-[current=true]:border-primary"
                >
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-primary">{t.client}</span>
                    <span>· {TICKET_STATUS[t.status]}</span>
                    {t.priority === "urgente" && (
                      <span className="rounded-full bg-destructive px-2 py-0.5 font-semibold text-destructive-foreground">
                        Urgente
                      </span>
                    )}
                    <span>· {when(t.updated_at)}</span>
                  </span>
                  <span className="mt-1 block font-medium text-primary">{t.subject}</span>
                  {t.site && <span className="block text-sm text-muted-foreground">{t.site}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nenhum chamado nesta situação.</Empty>
        )}
      </section>
      {open ? (
        <TicketDetail
          key={open.id}
          ticket={open}
          onChanged={(status) => {
            setSelected({ ...open, status });
            tickets.reload();
          }}
        />
      ) : (
        <Empty>Escolha um chamado para ver a conversa e responder.</Empty>
      )}
    </div>
  );
}

function TicketDetail({
  ticket,
  onChanged,
}: {
  ticket: TicketSummary;
  onChanged: (status: TicketStatus) => void;
}) {
  const messages = useLoad(() => listMessages(ticket.id), ticket.id);
  const ref = useScrollIntoViewOnMobile<HTMLElement>();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function act(action: () => Promise<void>, ok: string, next: TicketStatus) {
    if (busy) return;
    setBusy(true);
    setError("");
    setDone("");
    try {
      await action();
      setDone(ok);
      messages.reload();
      onChanged(next);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const changeStatus = (next: TicketStatus) =>
    void act(() => setTicketStatus(ticket.id, next), "Situação atualizada.", next);

  function send(e: FormEvent) {
    e.preventDefault();
    void act(
      async () => {
        await replyTicket(ticket.id, reply);
        setReply("");
      },
      "Resposta enviada.",
      "aguardando_cliente",
    );
  }

  return (
    <section
      ref={ref}
      aria-labelledby="chamado-titulo"
      className="grid content-start gap-4 rounded-2xl border border-border bg-card p-5"
    >
      <div>
        <p className="text-sm text-muted-foreground">
          {ticket.client}
          {ticket.site ? ` · ${ticket.site}` : ""}
        </p>
        <h2 id="chamado-titulo" className="text-xl font-semibold text-primary">
          {ticket.subject}
        </h2>
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-primary">
        Situação
        <select
          className={`${selectClass} w-auto`}
          value={ticket.status}
          disabled={busy}
          onChange={(e) => changeStatus(e.target.value as TicketStatus)}
        >
          {(Object.entries(TICKET_STATUS) as [TicketStatus, string][]).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <ol aria-label="Conversa" className="grid max-h-[28rem] gap-3 overflow-y-auto">
        {messages.data?.map((m) => (
          <li
            key={m.id}
            className={`rounded-xl p-3 text-sm ${m.author_role === "owner" ? "ml-6 bg-primary text-primary-foreground" : "mr-6 bg-secondary text-primary"}`}
          >
            <p className="mb-1 text-xs opacity-80">
              {m.author_role === "owner" ? "Aruá" : "Cliente"} · {when(m.created_at)}
            </p>
            <p className="whitespace-pre-line break-words">{m.body}</p>
          </li>
        ))}
      </ol>
      <Feedback error={messages.error} />
      <form onSubmit={send} className="grid gap-2">
        <Label htmlFor="resposta">Responder</Label>
        <Textarea
          id="resposta"
          rows={4}
          maxLength={LIMITS.message}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
        />
        <Feedback error={error} done={done} />
        <Button type="submit" disabled={busy || !reply.trim()} className="w-full sm:w-auto">
          {busy ? "Enviando…" : "Enviar resposta"}
        </Button>
      </form>
    </section>
  );
}
