// Peças repetidas nos painéis do dono e do cliente.
import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { selectClass } from "@/components/admin/fields";
import { Logo } from "@/components/site/Shapes";
import { Button } from "@/components/ui/button";
import type { Message } from "@/lib/portal/api";
import { when } from "./use-load";

export function PanelFrame({
  label,
  email,
  onSignOut,
  children,
}: {
  label: string;
  email: string;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-secondary">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span className="hidden sm:inline">{email}</span>
            <Button type="button" variant="outline" size="sm" onClick={onSignOut}>
              <LogOut aria-hidden="true" className="h-4 w-4" /> Sair
            </Button>
          </div>
        </div>
      </header>
      <main id="conteudo" className="mx-auto max-w-7xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}

/** Conversa de um chamado. As mensagens de quem está lendo ficam à direita. */
export function Conversation({
  messages,
  viewer,
}: {
  messages: Message[] | undefined;
  viewer: Message["author_role"];
}) {
  return (
    <ol
      aria-label="Conversa"
      tabIndex={0}
      className="grid max-h-[28rem] gap-3 overflow-y-auto rounded-xl"
    >
      {messages?.map((m) => (
        <li
          key={m.id}
          className={`rounded-xl p-3 text-sm ${m.author_role === viewer ? "ml-6 bg-primary text-primary-foreground" : "mr-6 bg-secondary text-primary"}`}
        >
          <p className="mb-1 text-xs opacity-80">
            {m.author_role === "owner" ? "Aruá" : viewer === "client" ? "Sua empresa" : "Cliente"} ·{" "}
            {when(m.created_at)}
          </p>
          <p className="whitespace-pre-line break-words">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function Feedback({ error, done }: { error?: string; done?: string }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  if (done)
    return (
      <p role="status" className="text-sm text-primary">
        {done}
      </p>
    );
  return null;
}

export function StatusFilter<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K | "todos";
  options: Record<K, string>;
  onChange: (v: K | "todos") => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium text-primary">
      {label}
      <select
        className={`${selectClass} w-auto`}
        value={value}
        onChange={(e) => onChange(e.target.value as K | "todos")}
      >
        <option value="todos">Todos</option>
        {(Object.entries(options) as [K, string][]).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border p-6 text-muted-foreground">
      {children}
    </p>
  );
}
