import { useState } from "react";
import { selectClass } from "@/components/admin/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  approveAccess,
  deleteAccessRequest,
  inviteMail,
  inviteText,
  inviteUrl,
  listAccessRequests,
  listClients,
  rejectAccess,
  REQUEST_STATUS,
  type AccessRequest,
  type Client,
  type RequestStatus,
} from "@/lib/portal/api";
import { Empty, Feedback, StatusFilter } from "./ui";
import { useAction, useLoad, when } from "./use-load";

export function RequestsTab() {
  const [status, setStatus] = useState<RequestStatus | "todos">("pendente");
  const list = useLoad(() => listAccessRequests(status), status);
  const clients = useLoad(listClients, "");
  const { state, act } = useAction(() => {
    list.reload();
    clients.reload();
  });
  // Só na memória desta tela: o banco guarda o hash e não mostra o endereço outra vez.
  const [invite, setInvite] = useState<{ request: AccessRequest; link: string } | null>(null);

  const approve = (request: AccessRequest, clientId: string) => {
    setInvite(null);
    act(async () => {
      const token = await approveAccess(request.id, clientId);
      setInvite({ request, link: inviteUrl(token, window.location.origin) });
    }, "Pedido aprovado. Envie o convite abaixo.");
  };
  const drop = (id: string) =>
    setInvite((current) => (current?.request.id === id ? null : current));

  return (
    <section aria-labelledby="pedidos-titulo" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pedidos-titulo" className="text-xl font-semibold text-primary">
          Pedidos de acesso
        </h2>
        <StatusFilter
          label="Situação"
          value={status}
          options={REQUEST_STATUS}
          onChange={setStatus}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Confira por telefone se a pessoa é mesmo da empresa antes de aprovar. Pedidos são apagados
        sozinhos depois de 60 dias.
      </p>
      <Feedback error={state.error || list.error || clients.error} done={state.done} />
      {invite && <InviteCard {...invite} />}
      {list.data?.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.map((r) => (
            <RequestCard
              key={r.id}
              request={r}
              clients={clients.data ?? []}
              onApprove={(clientId) => approve(r, clientId)}
              onReject={() => {
                drop(r.id);
                act(() => rejectAccess(r.id), "Pedido recusado.");
              }}
              onDelete={() => {
                if (!window.confirm(`Apagar o pedido de ${r.name}?`)) return;
                drop(r.id);
                act(() => deleteAccessRequest(r.id), "Pedido apagado.");
              }}
            />
          ))}
        </ul>
      ) : (
        !list.loading && <Empty>Nenhum pedido nesta situação.</Empty>
      )}
    </section>
  );
}

function RequestCard({
  request: r,
  clients,
  onApprove,
  onReject,
  onDelete,
}: {
  request: AccessRequest;
  clients: Client[];
  onApprove: (clientId: string) => void;
  onReject: () => void;
  onDelete: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const active = clients.filter((c) => c.status === "ativo");
  const sameEmail = active.find((c) => c.email.trim().toLowerCase() === r.email)?.id;
  const clientId = chosen ?? r.client_id ?? sameEmail ?? "";
  const open = r.status === "pendente" || r.status === "aprovado";
  return (
    <li className="grid content-start gap-2 rounded-2xl border border-border bg-card p-5">
      <p className="text-xs text-muted-foreground">
        {REQUEST_STATUS[r.status]} · {when(r.created_at)}
      </p>
      <p className="break-words font-semibold text-primary">
        {r.name} · {r.company}
      </p>
      <p className="break-words text-sm text-muted-foreground">
        {r.email} · {r.phone}
      </p>
      {open && (
        <label className="grid gap-1 text-sm font-medium text-primary">
          Cliente
          <select
            className={selectClass}
            value={clientId}
            onChange={(e) => setChosen(e.target.value)}
          >
            <option value="">Cadastrar como cliente novo</option>
            {active.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {open && (
          <>
            <Button type="button" size="sm" onClick={() => onApprove(clientId)}>
              {r.status === "aprovado" ? "Gerar outro convite" : "Aprovar e gerar convite"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onReject}>
              {r.status === "aprovado" ? "Cancelar convite" : "Recusar"}
            </Button>
          </>
        )}
        <Button type="button" size="sm" variant="outline" onClick={onDelete}>
          Apagar
        </Button>
      </div>
    </li>
  );
}

function InviteCard({ request, link }: { request: AccessRequest; link: string }) {
  const [copied, setCopied] = useState("");
  return (
    <div className="grid gap-3 rounded-2xl border border-highlight bg-card p-5">
      <h3 className="font-semibold text-primary">Convite de {request.name}</h3>
      <p className="text-sm text-muted-foreground">
        Envie só para <strong className="break-all">{request.email}</strong>: é isso que prova que o
        e-mail é da pessoa. Vale por 3 dias, funciona uma vez e não aparece de novo aqui.
      </p>
      <Input
        readOnly
        aria-label="Endereço do convite"
        value={link}
        onFocus={(e) => e.target.select()}
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <a href={inviteMail(request, link)}>Enviar por e-mail</a>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            void navigator.clipboard.writeText(inviteText(request.name, link)).then(
              () => setCopied("Mensagem copiada. Cole num e-mail para a pessoa."),
              () => setCopied("Não foi possível copiar. Selecione o endereço acima."),
            )
          }
        >
          Copiar mensagem
        </Button>
      </div>
      {copied && (
        <p role="status" className="text-sm text-primary">
          {copied}
        </p>
      )}
    </div>
  );
}
