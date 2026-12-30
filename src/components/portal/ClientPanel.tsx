import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "@/components/admin/fields";
import { whatsappMessages } from "@/content/site";
import { aruaWhatsapp, whatsappLinkProps } from "@/lib/arua-whatsapp";
import {
  LIMITS,
  PLANS,
  TICKET_STATUS,
  listMessages,
  listTickets,
  openTicket,
  readOwnData,
  replyTicket,
  setTicketStatus,
  type OwnData,
  type TicketInput,
  type TicketStatus,
  type TicketSummary,
} from "@/lib/portal/api";
import { Conversation, Empty, Feedback, PanelFrame } from "./ui";
import { messageOf, useLoad, when, useScrollIntoViewOnMobile } from "./use-load";

// Painel do cliente (fase 3): os próprios sites e chamados. O banco só devolve o que é dele.
const STATUS: Record<TicketStatus, string> = {
  ...TICKET_STATUS,
  aguardando_cliente: "Aguardando a sua resposta",
};

export function ClientPanel({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const own = useLoad(readOwnData, "cadastro");
  const tickets = useLoad(() => listTickets("todos"), "chamados");
  const [selected, setSelected] = useState<TicketSummary | "novo" | null>(null);
  const [sent, setSent] = useState("");
  const open =
    selected === "novo" || !selected
      ? null
      : (tickets.data?.find((t) => t.id === selected.id) ?? selected);

  return (
    <PanelFrame label="Área do cliente" email={email} onSignOut={onSignOut}>
      {own.error ? (
        <div className="grid gap-3">
          <Feedback error={own.error} />
          <Button type="button" className="w-fit" onClick={own.reload}>
            Tentar de novo
          </Button>
        </div>
      ) : !own.data ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : (
        <div className="grid gap-8">
          <div>
            <h1 className="text-2xl font-semibold text-primary">{own.data.name}</h1>
            {own.data.plan !== "outro" && (
              <p className="text-muted-foreground">Plano {PLANS[own.data.plan]}</p>
            )}
          </div>
          <OwnSites own={own.data} />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <section aria-labelledby="meus-chamados" className="grid content-start gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="meus-chamados" className="text-xl font-semibold text-primary">
                  Chamados
                </h2>
                <Button
                  type="button"
                  onClick={() => {
                    setSent("");
                    setSelected("novo");
                  }}
                >
                  Abrir chamado
                </Button>
              </div>
              {sent && (
                <div className="grid gap-2 rounded-xl border border-border bg-card p-4">
                  <Feedback done="Chamado aberto. A resposta da Aruá aparece aqui." />
                  <WhatsappLink message={whatsappMessages.ticket(sent)}>
                    Avisar a Aruá pelo WhatsApp
                  </WhatsappLink>
                </div>
              )}
              <Feedback error={tickets.error} />
              {tickets.data?.length ? (
                <ul className="grid gap-2">
                  {tickets.data.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSent("");
                          setSelected(t);
                        }}
                        aria-current={t.id === open?.id ? "true" : undefined}
                        className="tap w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:bg-secondary aria-[current=true]:border-primary"
                      >
                        <span className="block font-medium text-primary">{t.subject}</span>
                        <span
                          className={`text-sm ${t.status === "aguardando_cliente" ? "font-semibold text-primary" : "text-muted-foreground"}`}
                        >
                          {STATUS[t.status]}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {" "}
                          · {when(t.updated_at)}
                          {t.site ? ` · ${t.site}` : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : tickets.loading ? (
                <p className="text-muted-foreground">Carregando…</p>
              ) : (
                !tickets.error && <Empty>Você ainda não abriu nenhum chamado.</Empty>
              )}
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                disabled={tickets.loading}
                onClick={tickets.reload}
              >
                Atualizar lista
              </Button>
            </section>
            {selected === "novo" ? (
              <NewTicket
                own={own.data}
                onOpened={(subject) => {
                  setSelected(null);
                  setSent(subject);
                  tickets.reload();
                }}
              />
            ) : open ? (
              <TicketView
                key={open.id}
                ticket={open}
                onChanged={(status) => {
                  setSelected({ ...open, status });
                  tickets.reload();
                }}
              />
            ) : (
              <Empty>Escolha um chamado para ver a conversa ou abra um novo.</Empty>
            )}
          </div>
        </div>
      )}
    </PanelFrame>
  );
}

function WhatsappLink({ message, children }: { message: string; children: React.ReactNode }) {
  return (
    <a
      href={aruaWhatsapp(message)}
      {...whatsappLinkProps}
      className="tap inline-flex w-fit items-center font-medium text-primary underline underline-offset-4"
    >
      {children}
    </a>
  );
}

function OwnSites({ own }: { own: OwnData }) {
  return (
    <section aria-labelledby="meus-sites" className="grid gap-3">
      <h2 id="meus-sites" className="text-xl font-semibold text-primary">
        Seus sites
      </h2>
      {own.sites.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {own.sites.map((s) => {
            const check = own.checks[s.id];
            return (
              <li key={s.id} className="grid gap-1 rounded-xl border border-border bg-card p-4">
                <h3 className="font-medium text-primary">{s.name}</h3>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-sm text-primary underline underline-offset-4"
                >
                  {s.url}
                </a>
                <p className="text-sm text-muted-foreground">
                  {check
                    ? `${check.ok ? "No ar" : "Fora do ar"} na verificação de ${when(check.checked_at)}`
                    : "Ainda sem verificação automática"}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Nenhum site cadastrado ainda.</Empty>
      )}
    </section>
  );
}

function NewTicket({ own, onOpened }: { own: OwnData; onOpened: (subject: string) => void }) {
  const ref = useScrollIntoViewOnMobile<HTMLFormElement>();
  const only = own.sites.length === 1 ? own.sites[0] : undefined;
  const [form, setForm] = useState<TicketInput>({
    subject: "",
    body: "",
    site_id: only?.id ?? "",
    priority: "normal",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof TicketInput>(k: K, v: TicketInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await openTicket(form);
      onOpened(form.subject.trim());
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form
      ref={ref}
      onSubmit={submit}
      aria-labelledby="novo-chamado"
      className="grid content-start gap-4 rounded-2xl border border-border bg-card p-5"
    >
      <h2 id="novo-chamado" className="text-xl font-semibold text-primary">
        Novo chamado
      </h2>
      <div className="grid gap-1.5">
        <Label htmlFor="chamado-assunto">Assunto</Label>
        <Input
          id="chamado-assunto"
          maxLength={LIMITS.subject}
          value={form.subject}
          onChange={(e) => set("subject", e.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {own.sites.length > 0 && (
          <label className="grid gap-1.5 text-sm font-medium">
            Sobre qual site
            <select
              className={selectClass}
              value={form.site_id}
              onChange={(e) => set("site_id", e.target.value)}
            >
              <option value="">Nenhum em especial</option>
              {own.sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Prioridade
          <select
            className={selectClass}
            value={form.priority}
            onChange={(e) => set("priority", e.target.value as TicketInput["priority"])}
          >
            <option value="normal">Normal</option>
            <option value="urgente">Urgente (site fora do ar)</option>
          </select>
        </label>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="chamado-texto">O que você precisa</Label>
        <Textarea
          id="chamado-texto"
          rows={6}
          maxLength={LIMITS.message}
          aria-describedby="chamado-aviso"
          value={form.body}
          onChange={(e) => set("body", e.target.value)}
        />
        <p id="chamado-aviso" className="text-sm text-muted-foreground">
          Não escreva senhas nem dados de cartão aqui.
        </p>
      </div>
      {form.priority === "urgente" && (
        <p className="text-sm text-primary">
          Em caso urgente, abra o chamado e avise também pelo WhatsApp: o link aparece depois do
          envio.
        </p>
      )}
      <Feedback error={error} />
      <Button type="submit" disabled={busy} className="w-full sm:w-fit">
        {busy ? "Enviando…" : "Enviar chamado"}
      </Button>
    </form>
  );
}

function TicketView({
  ticket,
  onChanged,
}: {
  ticket: TicketSummary;
  onChanged: (status: TicketStatus) => void;
}) {
  const messages = useLoad(() => listMessages(ticket.id), `${ticket.id} ${ticket.updated_at}`);
  const ref = useScrollIntoViewOnMobile<HTMLElement>();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState({ error: "", done: "" });
  const solved = ticket.status === "resolvido";

  async function act(action: () => Promise<void>, done: string, next: TicketStatus) {
    if (busy) return;
    setBusy(true);
    setState({ error: "", done: "" });
    try {
      await action();
      setState({ error: "", done });
      messages.reload();
      onChanged(next);
    } catch (e) {
      setState({ error: messageOf(e), done: "" });
    } finally {
      setBusy(false);
    }
  }

  function send(e: FormEvent) {
    e.preventDefault();
    void act(
      async () => {
        await replyTicket(ticket.id, reply);
        setReply("");
      },
      "Mensagem enviada.",
      "aberto",
    );
  }

  return (
    <section
      ref={ref}
      aria-labelledby="chamado-titulo"
      className="grid content-start gap-4 rounded-2xl border border-border bg-card p-5"
    >
      <div>
        <h2 id="chamado-titulo" className="break-words text-xl font-semibold text-primary">
          {ticket.subject}
        </h2>
        <p className="text-sm text-muted-foreground">
          {STATUS[ticket.status]}
          {ticket.priority === "urgente" ? " · Urgente" : ""}
          {ticket.site ? ` · ${ticket.site}` : ""}
        </p>
      </div>
      <Conversation messages={messages.data} viewer="client" />
      <Feedback error={messages.error} />
      <form onSubmit={send} className="grid gap-2">
        <Label htmlFor="mensagem">
          {solved ? "Ainda precisa de ajuda? Escreva para reabrir" : "Sua mensagem"}
        </Label>
        <Textarea
          id="mensagem"
          rows={4}
          maxLength={LIMITS.message}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
        />
        <Feedback error={state.error} done={state.done} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy || !reply.trim()}>
            {busy ? "Enviando…" : "Enviar mensagem"}
          </Button>
          {!solved && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void act(
                  () => setTicketStatus(ticket.id, "resolvido"),
                  "Chamado encerrado.",
                  "resolvido",
                )
              }
            >
              Já foi resolvido
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
