import { useState } from "react";
import { Button } from "@/components/ui/button";
import { contact } from "@/content/site";
import {
  COMMENT_STATUS,
  CONTACT_STATUS,
  deleteComment,
  deleteContact,
  listComments,
  listContacts,
  setCommentStatus,
  setContactStatus,
  whatsappNumber,
  type CommentStatus,
  type ContactStatus,
} from "@/lib/portal/api";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import { Empty, Feedback, StatusFilter } from "./ui";
import { messageOf, useLoad, when } from "./use-load";

function useAction(reload: () => void) {
  const [state, setState] = useState({ error: "", done: "" });
  const act = (action: () => Promise<void>, done: string) => {
    setState({ error: "", done: "" });
    action().then(
      () => {
        setState({ error: "", done });
        reload();
      },
      (e: unknown) => setState({ error: messageOf(e), done: "" }),
    );
  };
  return { state, act };
}

export function CommentsTab() {
  const [status, setStatus] = useState<CommentStatus | "todos">("pendente");
  const list = useLoad(() => listComments(status), status);
  const { state, act } = useAction(list.reload);
  return (
    <section aria-labelledby="comentarios-titulo" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="comentarios-titulo" className="text-xl font-semibold text-primary">
          Comentários do site
        </h2>
        <StatusFilter
          label="Situação"
          value={status}
          options={COMMENT_STATUS}
          onChange={setStatus}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Só os aprovados aparecem no site, na seção "Quem já vende melhor com a Aruá".
      </p>
      <Feedback error={state.error || list.error} done={state.done} />
      {list.data?.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.map((c) => (
            <li key={c.id} className="grid gap-3 rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">
                {COMMENT_STATUS[c.status]} · {when(c.created_at)}
              </p>
              <blockquote className="whitespace-pre-line break-words text-primary">
                “{c.comment}”
              </blockquote>
              <p className="text-sm font-semibold text-primary">
                {c.name}
                {c.company && (
                  <span className="font-normal text-muted-foreground"> · {c.company}</span>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {c.status !== "aprovado" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      act(() => setCommentStatus(c.id, "aprovado"), "Comentário publicado no site.")
                    }
                  >
                    Aprovar
                  </Button>
                )}
                {c.status !== "recusado" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      act(() => setCommentStatus(c.id, "recusado"), "Comentário recusado.")
                    }
                  >
                    {c.status === "aprovado" ? "Tirar do site" : "Recusar"}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (window.confirm("Apagar este comentário de vez?"))
                      act(() => deleteComment(c.id), "Comentário apagado.");
                  }}
                >
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        !list.loading && <Empty>Nenhum comentário nesta situação.</Empty>
      )}
    </section>
  );
}

export function ContactsTab() {
  const [status, setStatus] = useState<ContactStatus | "todos">("novo");
  const list = useLoad(() => listContacts(status), status);
  const { state, act } = useAction(list.reload);
  return (
    <section aria-labelledby="contatos-titulo" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="contatos-titulo" className="text-xl font-semibold text-primary">
          Contatos do site
        </h2>
        <StatusFilter
          label="Situação"
          value={status}
          options={CONTACT_STATUS}
          onChange={setStatus}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Pessoas que autorizaram guardar o contato ao falar com a Aruá pelo site.
      </p>
      <Feedback error={state.error || list.error} done={state.done} />
      {list.data?.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.map((c) => (
            <li key={c.id} className="grid gap-2 rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">
                {contact.topics[c.topic as keyof typeof contact.topics] ?? c.topic} ·{" "}
                {CONTACT_STATUS[c.status]} · {when(c.created_at)}
              </p>
              <p className="font-semibold text-primary">{c.name}</p>
              {c.message && (
                <p className="whitespace-pre-line break-words text-sm text-muted-foreground">
                  {c.message}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <a
                    href={buildWhatsappUrl(
                      whatsappNumber(c.phone),
                      `Olá, ${c.name}! Aqui é da Aruá, sobre o contato que você deixou no site.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Responder no WhatsApp
                  </a>
                </Button>
                {c.status !== "respondido" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      act(() => setContactStatus(c.id, "respondido"), "Marcado como respondido.")
                    }
                  >
                    Marcar como respondido
                  </Button>
                )}
                {c.status !== "arquivado" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      act(() => setContactStatus(c.id, "arquivado"), "Contato arquivado.")
                    }
                  >
                    Arquivar
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Apagar os dados de ${c.name}? Use quando a pessoa pedir a exclusão.`,
                      )
                    )
                      act(() => deleteContact(c.id), "Contato apagado.");
                  }}
                >
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        !list.loading && <Empty>Nenhum contato nesta situação.</Empty>
      )}
    </section>
  );
}
