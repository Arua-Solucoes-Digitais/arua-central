import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "@/components/admin/fields";
import {
  LIMITS,
  PLANS,
  deleteBy,
  deleteClient,
  deleteSite,
  latestChecks,
  linkUser,
  listAccounts,
  listClients,
  listSites,
  readNotes,
  revokeAccount,
  saveClient,
  saveNotes,
  saveSite,
  type Client,
  type ClientInput,
  type Plan,
} from "@/lib/portal/api";
import { Empty, Feedback } from "./ui";
import { messageOf, useLoad, when, useScrollIntoViewOnMobile } from "./use-load";

const EMPTY: ClientInput = {
  name: "",
  contact_name: "",
  email: "",
  phone: "",
  plan: "essencial",
  status: "ativo",
};

export function ClientsTab() {
  const clients = useLoad(listClients, "clientes");
  const [selected, setSelected] = useState<string | "novo" | null>(null);
  const current = clients.data?.find((c) => c.id === selected);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
      <section aria-labelledby="clientes-lista" className="grid content-start gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="clientes-lista" className="text-xl font-semibold text-primary">
            Clientes
          </h2>
          <Button type="button" onClick={() => setSelected("novo")}>
            Novo cliente
          </Button>
        </div>
        <Feedback error={clients.error} />
        {clients.data?.length ? (
          <ul className="grid gap-2">
            {clients.data.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelected(c.id)}
                  aria-current={c.id === selected ? "true" : undefined}
                  className="tap w-full rounded-xl border border-border bg-card p-4 text-left hover:bg-secondary aria-[current=true]:border-primary"
                >
                  <span className="block font-medium text-primary">{c.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {PLANS[c.plan]} · {c.status === "ativo" ? "Ativo" : "Inativo"}
                  </span>
                  {c.inactive_since && <DeleteBy since={c.inactive_since} />}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !clients.loading && <Empty>Nenhum cliente cadastrado ainda.</Empty>
        )}
      </section>
      {selected === "novo" ? (
        <ClientEditor
          key="novo"
          onSaved={(id) => {
            clients.reload();
            setSelected(id);
          }}
        />
      ) : current ? (
        <ClientEditor
          key={current.id}
          client={current}
          onSaved={clients.reload}
          onDeleted={() => {
            setSelected(null);
            clients.reload();
          }}
        />
      ) : (
        <Empty>Escolha um cliente ou cadastre um novo.</Empty>
      )}
    </div>
  );
}

function DeleteBy({ since }: { since: string }) {
  const limit = deleteBy(since);
  const late = limit < new Date();
  return (
    <span className={`block text-sm ${late ? "font-semibold text-destructive" : "text-primary"}`}>
      {late ? "Prazo vencido: apagar os dados desde" : "Apagar os dados até"}{" "}
      {limit.toLocaleDateString("pt-BR")}
    </span>
  );
}

function ClientEditor({
  client,
  onSaved,
  onDeleted,
}: {
  client?: Client;
  onSaved: (id: string) => void;
  onDeleted?: () => void;
}) {
  const ref = useScrollIntoViewOnMobile<HTMLElement>();
  const [form, setForm] = useState<ClientInput>(client ? { ...client } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const set = <K extends keyof ClientInput>(k: K, v: ClientInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setDone("");
    try {
      const id = await saveClient(form, client?.id);
      setDone(client ? "Cliente atualizado." : "Cliente cadastrado.");
      onSaved(id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!client || !onDeleted) return;
    if (
      !window.confirm(
        `Apagar ${client.name}? Somem também os sites, verificações e chamados dele. As contas de login (veja os e-mails em “Acesso do cliente”) precisam ser apagadas à parte, no Supabase: Authentication → Users.`,
      )
    )
      return;
    try {
      await deleteClient(client.id);
      onDeleted();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const field = (
    k: "name" | "contact_name" | "email" | "phone",
    label: string,
    max: number,
    type = "text",
  ) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`cliente-${k}`}>{label}</Label>
      <Input
        id={`cliente-${k}`}
        type={type}
        maxLength={max}
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </div>
  );

  return (
    <section
      ref={ref}
      aria-labelledby="cliente-titulo"
      className="grid content-start gap-6 rounded-2xl border border-border bg-card p-5"
    >
      <form onSubmit={submit} className="grid gap-4">
        <h2 id="cliente-titulo" className="text-xl font-semibold text-primary">
          {client ? client.name : "Novo cliente"}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("name", "Nome do cliente *", LIMITS.clientName)}
          {field("contact_name", "Pessoa de contato", LIMITS.contactName)}
          {field("email", "E-mail", LIMITS.email, "email")}
          {field("phone", "Telefone", LIMITS.phone, "tel")}
          <label className="grid gap-1.5 text-sm font-medium">
            Plano
            <select
              className={selectClass}
              value={form.plan}
              onChange={(e) => set("plan", e.target.value as Plan)}
            >
              {(Object.entries(PLANS) as [Plan, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Situação
            <select
              className={selectClass}
              value={form.status}
              onChange={(e) => set("status", e.target.value as ClientInput["status"])}
            >
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo (contrato encerrado, sem acesso)</option>
            </select>
          </label>
        </div>
        <Feedback error={error} done={done} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? "Salvando…" : client ? "Salvar alterações" : "Cadastrar cliente"}
          </Button>
          {client && (
            <Button type="button" variant="outline" onClick={() => void remove()}>
              Apagar cliente
            </Button>
          )}
        </div>
      </form>
      {client && (
        <>
          <Notes clientId={client.id} />
          <Sites clientId={client.id} />
          <Access clientId={client.id} />
        </>
      )}
    </section>
  );
}

function Notes({ clientId }: { clientId: string }) {
  const loaded = useLoad(() => readNotes(clientId), clientId);
  const [notes, setNotes] = useState<string | null>(null);
  const [state, setState] = useState({ error: "", done: "" });
  const value = notes ?? loaded.data ?? "";
  return (
    <div className="grid gap-2 border-t border-border pt-5">
      <Label htmlFor="cliente-notas">Anotações internas (o cliente não vê)</Label>
      <Textarea
        id="cliente-notas"
        disabled={loaded.data === undefined}
        rows={4}
        maxLength={LIMITS.notes}
        value={value}
        onChange={(e) => setNotes(e.target.value)}
      />
      <Feedback error={state.error || loaded.error} done={state.done} />
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        // Sem ter lido as anotações, salvar apagaria o que está no banco.
        disabled={loaded.data === undefined}
        onClick={() =>
          void saveNotes(clientId, value).then(
            () => setState({ error: "", done: "Anotações salvas." }),
            (e: unknown) => setState({ error: messageOf(e), done: "" }),
          )
        }
      >
        Salvar anotações
      </Button>
    </div>
  );
}

function Sites({ clientId }: { clientId: string }) {
  const sites = useLoad(async () => {
    const list = await listSites(clientId);
    return { list, checks: await latestChecks(list.map((s) => s.id)) };
  }, clientId);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("https://");
  const [state, setState] = useState({ error: "", done: "" });

  async function act(action: () => Promise<void>, done: string) {
    setState({ error: "", done: "" });
    try {
      await action();
      setState({ error: "", done });
      sites.reload();
    } catch (e) {
      setState({ error: messageOf(e), done: "" });
    }
  }

  return (
    <div className="grid gap-3 border-t border-border pt-5">
      <h3 className="font-semibold text-primary">Sites</h3>
      {sites.data?.list.length ? (
        <ul className="grid gap-2">
          {sites.data.list.map((s) => {
            const check = sites.data?.checks[s.id];
            return (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary p-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="block font-medium text-primary">{s.name}</span>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-primary underline"
                  >
                    {s.url}
                  </a>
                  <span className="block text-muted-foreground">
                    {check
                      ? `${check.ok ? "No ar" : "Fora do ar"} · verificado em ${when(check.checked_at)}`
                      : "Ainda não verificado (o monitoramento chega na fase 4)"}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void act(
                        () => saveSite({ ...s, monitored: !s.monitored }, s.id),
                        "Site atualizado.",
                      )
                    }
                  >
                    {s.monitored ? "Parar de monitorar" : "Monitorar"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Remover ${s.name}?`))
                        void act(() => deleteSite(s.id), "Site removido.");
                    }}
                  >
                    Remover
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        !sites.loading && <p className="text-sm text-muted-foreground">Nenhum site cadastrado.</p>
      )}
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            await saveSite({ client_id: clientId, name, url, monitored: true });
            setName("");
            setUrl("https://");
          }, "Site adicionado.");
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="site-nome">Nome do site</Label>
          <Input
            id="site-nome"
            maxLength={LIMITS.siteName}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="site-url">Endereço (https://)</Label>
          <Input
            id="site-url"
            type="url"
            maxLength={LIMITS.url}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
        <Button type="submit">Adicionar site</Button>
      </form>
      <Feedback error={state.error || sites.error} done={state.done} />
    </div>
  );
}

function Access({ clientId }: { clientId: string }) {
  const accounts = useLoad(() => listAccounts(clientId), clientId);
  const [email, setEmail] = useState("");
  const [state, setState] = useState({ error: "", done: "" });

  const act = (action: () => Promise<void>, done: string) =>
    void action().then(
      () => {
        setState({ error: "", done });
        accounts.reload();
      },
      (err: unknown) => setState({ error: messageOf(err), done: "" }),
    );
  const link = (address: string, done: string) =>
    act(async () => {
      await linkUser(address, clientId);
      setEmail("");
    }, done);

  return (
    <div className="grid gap-3 border-t border-border pt-5">
      <h3 className="font-semibold text-primary">Acesso do cliente</h3>
      {accounts.data?.length ? (
        <ul className="grid gap-2">
          {accounts.data.map((a) => (
            <li
              key={a.user_id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary p-3 text-sm"
            >
              <span className="min-w-0">
                <span className="block break-all font-medium text-primary">{a.email}</span>
                <span className="text-muted-foreground">
                  {a.revoked_at
                    ? `Acesso retirado em ${when(a.revoked_at)}`
                    : `Com acesso desde ${when(a.linked_at)}`}
                </span>
              </span>
              {a.revoked_at ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => link(a.email, "Acesso devolvido.")}
                >
                  Devolver acesso
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Retirar o acesso de ${a.email}? Vale na hora.`))
                      act(() => revokeAccount(a.user_id), "Acesso retirado.");
                  }}
                >
                  Retirar acesso
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !accounts.loading &&
        !accounts.error && (
          <p className="text-sm text-muted-foreground">Nenhuma conta com acesso.</p>
        )
      )}
      <p className="text-sm text-muted-foreground">
        Com o e-mail preenchido no cadastro acima, o cliente entra sozinho com Google ou Facebook.
        Trocar esse e-mail não tira o acesso de quem já entrou: use “Retirar acesso”. Para login com
        senha, crie a conta no Supabase (Authentication → Users) e ligue pelo e-mail aqui.
      </p>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          link(email, "Conta ligada a este cliente.");
        }}
      >
        <Label htmlFor="acesso-email" className="sr-only">
          E-mail da conta do cliente
        </Label>
        <Input
          id="acesso-email"
          type="email"
          placeholder="email@docliente.com.br"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!email.trim()}>
          Ligar conta
        </Button>
      </form>
      <Feedback error={state.error || accounts.error} done={state.done} />
    </div>
  );
}
