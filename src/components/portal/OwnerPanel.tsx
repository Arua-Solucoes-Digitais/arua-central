import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Logo } from "@/components/site/Shapes";
import {
  PORTAL_ENABLED,
  SOCIAL,
  readSession,
  returnProblem,
  signIn,
  signInWith,
  signOut,
  socialProviders,
  type Session,
  type SocialProvider,
} from "@/lib/portal/api";
import { aruaWhatsapp, whatsappLinkProps } from "@/lib/arua-whatsapp";
import { FORMS_ENABLED } from "@/lib/public-forms";
import { withBase } from "@/lib/paths";
import { ClientsTab } from "./ClientsTab";
import { FirstPassword } from "./FirstPassword";
import { SecondFactor } from "./SecondFactor";
import { CommentsTab, ContactsTab } from "./ModerationTabs";
import { RequestsTab } from "./RequestsTab";
import { TicketsTab } from "./TicketsTab";
import { ClientPanel } from "./ClientPanel";
import { PanelFrame } from "./ui";
import { messageOf } from "./use-load";

// Entrada única de /painel, para o dono e para os clientes. O banco decide o acesso: aqui só escolhemos o que
// mostrar para cada papel.
export function OwnerPanelPage() {
  const [session, setSession] = useState<Session | "loading" | "failed">("loading");
  const [notice, setNotice] = useState("");
  const refresh = () => void readSession().then(setSession, () => setSession("failed"));
  useEffect(() => {
    if (!PORTAL_ENABLED) return;
    const problem = returnProblem(window.location.href);
    if (problem) {
      setNotice(problem);
      window.history.replaceState(null, "", window.location.pathname);
    }
    refresh();
  }, []);

  if (!PORTAL_ENABLED)
    return (
      <Shell>
        <p>O painel não está disponível neste ambiente.</p>
      </Shell>
    );
  if (session === "loading")
    return (
      <Shell>
        <p className="text-muted-foreground">Carregando…</p>
      </Shell>
    );
  if (session === "failed")
    return (
      <Shell>
        <p role="alert">Não foi possível conectar ao painel agora.</p>
        <Button type="button" className="mt-4" onClick={refresh}>
          Tentar de novo
        </Button>
      </Shell>
    );
  if (session.status === "signedOut")
    return (
      <Shell>
        <Login onDone={refresh} notice={notice} />
      </Shell>
    );

  const out = () => void signOut().then(() => setSession({ status: "signedOut" }));
  if (session.role === null)
    return (
      <Shell>
        <div className="grid max-w-md gap-4">
          <p>A conta {session.email} não tem acesso. Se você é cliente, fale com a Aruá.</p>
          <Button type="button" variant="outline" className="w-fit" onClick={out}>
            Sair
          </Button>
        </div>
      </Shell>
    );
  if (session.step === "password")
    return (
      <Shell>
        <FirstPassword email={session.email} onDone={refresh} onSignOut={out} />
      </Shell>
    );
  if (session.role === "client") return <ClientPanel email={session.email} onSignOut={out} />;
  if (session.step !== "ok")
    return (
      <Shell>
        <SecondFactor step={session.step} onDone={refresh} onSignOut={out} />
      </Shell>
    );

  return (
    <PanelFrame label="Painel" email={session.email} onSignOut={out}>
      <h1 className="sr-only">Painel da Aruá</h1>
      <Tabs defaultValue="chamados">
        <TabsList className="mb-6 h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="chamados" className="min-h-10 px-4">
            Chamados
          </TabsTrigger>
          <TabsTrigger value="pedidos" className="min-h-10 px-4">
            Pedidos de acesso
          </TabsTrigger>
          <TabsTrigger value="clientes" className="min-h-10 px-4">
            Clientes
          </TabsTrigger>
          <TabsTrigger value="comentarios" className="min-h-10 px-4">
            Comentários
          </TabsTrigger>
          <TabsTrigger value="contatos" className="min-h-10 px-4">
            Contatos
          </TabsTrigger>
        </TabsList>
        <TabsContent value="chamados">
          <TicketsTab />
        </TabsContent>
        <TabsContent value="pedidos">
          <RequestsTab />
        </TabsContent>
        <TabsContent value="clientes">
          <ClientsTab />
        </TabsContent>
        <TabsContent value="comentarios">
          <CommentsTab />
        </TabsContent>
        <TabsContent value="contatos">
          <ContactsTab />
        </TabsContent>
      </Tabs>
    </PanelFrame>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="conteudo"
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-secondary px-4 text-center text-primary"
    >
      <Logo />
      <h1 className="text-2xl font-semibold">Área do cliente</h1>
      <div className="w-full max-w-sm text-left">{children}</div>
    </main>
  );
}

function Login({ onDone, notice }: { onDone: () => void; notice: string }) {
  const [providers, setProviders] = useState<SocialProvider[]>([]);
  useEffect(() => void socialProviders().then(setProviders), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signIn(email, password);
      onDone();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft"
    >
      <div className="grid gap-1.5">
        <Label htmlFor="painel-email">E-mail</Label>
        <Input
          id="painel-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="painel-senha">Senha</Label>
        <Input
          id="painel-senha"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || !email || !password}>
        {busy ? "Entrando…" : "Entrar"}
      </Button>
      {providers.length > 0 && (
        <div className="grid gap-2 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">Ou entre com a conta que você já usa:</p>
          {providers.map((p) => (
            <Button
              key={p}
              type="button"
              variant="outline"
              onClick={() => void signInWith(p).catch((e: unknown) => setError(messageOf(e)))}
            >
              Entrar com {SOCIAL[p]}
            </Button>
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        O acesso é liberado pela Aruá.{" "}
        <a
          {...(FORMS_ENABLED
            ? { href: withBase("/cadastro") }
            : {
                href: aruaWhatsapp("Olá! Quero acesso à Área do cliente da Aruá."),
                ...whatsappLinkProps,
              })}
          className="font-medium text-primary underline underline-offset-4"
        >
          Pedir acesso
        </a>
      </p>
    </form>
  );
}
