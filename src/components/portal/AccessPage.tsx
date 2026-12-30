import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/site/Shapes";
import { useProtectedForm } from "@/components/site/use-protected-form";
import { aruaWhatsapp, whatsappLinkProps } from "@/lib/arua-whatsapp";
import { phoneDigits } from "@/lib/contact-store";
import { withBase } from "@/lib/paths";
import { passwordProblem } from "@/lib/portal/api";
import { FORMS_ENABLED, readInvite, type FormProblem, type Invite } from "@/lib/public-forms";

const MESSAGES: Record<FormProblem, string> = {
  captcha: "Não foi possível confirmar que não é um robô. Recarregue a página e tente de novo.",
  limit: "Muitas tentativas agora. Tente de novo mais tarde.",
  invalid: "Confira os campos e tente de novo.",
  invite: "Este convite não vale mais. Ele dura 3 dias e funciona uma vez só. Peça outro à Aruá.",
  exists: "Este e-mail já tem conta. Use a tela de entrada.",
  error: "Não foi possível concluir agora. Tente de novo em instantes.",
};
const link = "font-medium text-primary underline underline-offset-4";

export function AccessPage({ enabled = FORMS_ENABLED }: { enabled?: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const take = () => {
      const found = /^#convite=([0-9a-f]{64})$/.exec(window.location.hash)?.[1];
      if (!found) return;
      // Tira o código da barra de endereço e do histórico; daqui em diante ele só fica na memória da página.
      window.history.replaceState(window.history.state, "", window.location.pathname);
      setToken(found);
    };
    take();
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, []);

  if (!enabled)
    return (
      <Shell title="Pedir acesso">
        <p>
          Para pedir acesso à Área do cliente, fale com a Aruá pelo{" "}
          <a
            href={aruaWhatsapp("Olá! Quero acesso à Área do cliente da Aruá.")}
            {...whatsappLinkProps}
            className={link}
          >
            WhatsApp
          </a>
          .
        </p>
      </Shell>
    );
  return token ? <Register key={token} token={token} /> : <Request />;
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main
      id="conteudo"
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-secondary px-4 py-10 text-center text-primary"
    >
      <a href={withBase("/")} aria-label="Voltar ao site da Aruá">
        <Logo />
      </a>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="grid w-full max-w-md gap-4 text-left">
        {children}
        <p className="text-sm text-muted-foreground">
          Já tem acesso?{" "}
          <a href={withBase("/painel")} className={link}>
            Entrar
          </a>
        </p>
      </div>
    </main>
  );
}

const card = "relative grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft";

function Field({
  id,
  label,
  value,
  onChange,
  ...rest
}: { id: string; label: string; value: string; onChange: (v: string) => void } & Omit<
  React.ComponentProps<"input">,
  "onChange" | "value" | "id"
>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}

function Alert({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;
}

function Request() {
  const [form, setForm] = useState({ name: "", company: "", email: "", phone: "", website: "" });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const busy = useRef(false);
  const { box, submit } = useProtectedForm("access", consent);
  const set = (field: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [field]: v }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const digits = phoneDigits(form.phone).length;
    if (!form.name.trim() || !form.company.trim())
      return setError("Informe o seu nome e o da empresa.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim()))
      return setError("Informe um e-mail válido.");
    if (digits < 10 || digits > 15) return setError("Informe o telefone com DDD.");
    if (!consent) return setError("Marque a autorização para enviar.");
    setError("");
    busy.current = true;
    setState("sending");
    const result = await submit({ ...form, consent: true });
    busy.current = false;
    if (result.ok) return setState("done");
    setState("idle");
    setError(MESSAGES[result.code]);
  }

  if (state === "done")
    return (
      <Shell title="Pedido enviado">
        <p role="status" className={card}>
          A Aruá vai conferir o seu pedido. Se for aprovado, você recebe por e-mail o endereço para
          criar a sua senha.
        </p>
      </Shell>
    );
  return (
    <Shell title="Pedir acesso à Área do cliente">
      <form onSubmit={onSubmit} noValidate className={card}>
        <Field
          id="acesso-nome"
          label="Seu nome"
          autoComplete="name"
          maxLength={120}
          value={form.name}
          onChange={set("name")}
        />
        <Field
          id="acesso-empresa"
          label="Empresa"
          autoComplete="organization"
          maxLength={120}
          value={form.company}
          onChange={set("company")}
        />
        <Field
          id="acesso-email"
          label="E-mail da empresa"
          type="email"
          autoComplete="email"
          maxLength={160}
          aria-describedby="acesso-email-ajuda"
          value={form.email}
          onChange={set("email")}
        />
        <p id="acesso-email-ajuda" className="-mt-2 text-xs text-muted-foreground">
          O convite vai para este e-mail, e é com ele que você vai entrar.
        </p>
        <Field
          id="acesso-telefone"
          label="Telefone com DDD"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          value={form.phone}
          onChange={set("phone")}
        />
        {/* Campo-armadilha contra robôs: invisível e fora da navegação por teclado. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label htmlFor="acesso-site">Não preencha</label>
          <input
            id="acesso-site"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(e) => set("website")(e.target.value)}
          />
        </div>
        <div className="flex items-start gap-2">
          <input
            id="acesso-consent"
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0 accent-primary"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <Label
            htmlFor="acesso-consent"
            className="font-normal leading-snug text-muted-foreground"
          >
            Autorizo a Aruá a usar estes dados para analisar o meu pedido de acesso, conforme a{" "}
            <a href={withBase("/privacidade")} className={link}>
              Política de Privacidade
            </a>
            .
          </Label>
        </div>
        <div ref={box} />
        <Alert>{error}</Alert>
        <Button type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Enviando…" : "Enviar pedido"}
        </Button>
      </form>
    </Shell>
  );
}

function Register({ token }: { token: string }) {
  const [invite, setInvite] = useState<Invite | FormProblem | "loading">("loading");
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const busy = useRef(false);
  const { box, submit } = useProtectedForm("register", typeof invite === "object");
  const check = () => {
    setInvite("loading");
    void readInvite(token).then(setInvite);
  };
  useEffect(() => void readInvite(token).then(setInvite), [token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const problem = passwordProblem(password, repeated);
    if (problem) return setError(problem);
    setError("");
    busy.current = true;
    setState("sending");
    const result = await submit({ token, password });
    busy.current = false;
    if (result.ok) {
      setPassword("");
      setRepeated("");
      return setState("done");
    }
    setState("idle");
    setError(
      result.code === "invalid" ? "Senha não aceita. Escolha outra." : MESSAGES[result.code],
    );
  }

  if (state === "done")
    return (
      <Shell title="Acesso criado">
        <p role="status" className={card}>
          Pronto! Use o seu e-mail e a senha que você criou para entrar.
        </p>
        <Button asChild>
          <a href={withBase("/painel")}>Entrar na Área do cliente</a>
        </Button>
      </Shell>
    );
  if (typeof invite === "string")
    return (
      <Shell title="Criar acesso">
        {invite === "loading" ? (
          <p className="text-muted-foreground">Conferindo o convite…</p>
        ) : (
          <div className={card}>
            <Alert>{MESSAGES[invite]}</Alert>
            {invite !== "invite" && (
              <Button type="button" onClick={check}>
                Tentar de novo
              </Button>
            )}
          </div>
        )}
      </Shell>
    );
  return (
    <Shell title="Crie a sua senha">
      <form onSubmit={onSubmit} noValidate className={card}>
        <Field
          id="cadastro-email"
          label={`E-mail de acesso (${invite.company})`}
          type="email"
          autoComplete="username"
          readOnly
          value={invite.email}
          onChange={() => {}}
        />
        <Field
          id="cadastro-senha"
          label="Senha"
          type="password"
          autoComplete="new-password"
          aria-describedby="cadastro-ajuda"
          value={password}
          onChange={setPassword}
        />
        <p id="cadastro-ajuda" className="-mt-2 text-xs text-muted-foreground">
          Pelo menos 10 caracteres. Não repita a senha de outro serviço. Ninguém da Aruá consegue
          ver a senha que você criar.
        </p>
        <Field
          id="cadastro-repetida"
          label="Repita a senha"
          type="password"
          autoComplete="new-password"
          value={repeated}
          onChange={setRepeated}
        />
        <div ref={box} />
        <Alert>{error}</Alert>
        <Button type="submit" disabled={state === "sending" || !password || !repeated}>
          {state === "sending" ? "Criando…" : "Criar acesso"}
        </Button>
      </form>
    </Shell>
  );
}
