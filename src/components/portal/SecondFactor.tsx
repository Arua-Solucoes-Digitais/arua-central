import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmCode, startEnrollment, type Enrollment } from "@/lib/portal/api";
import { messageOf } from "./use-load";

// Segundo fator do dono, por aplicativo autenticador (Google Authenticator, Authy, 1Password…).
export function SecondFactor({
  step,
  onDone,
  onSignOut,
}: {
  step: "enroll" | "verify";
  onDone: () => void;
  onSignOut: () => void;
}) {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act(async () => {
      await confirmCode(code, enrollment?.factorId);
      onDone();
    });
  };
  const askCode = step === "verify" || enrollment !== null;

  return (
    <div className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
      <h2 className="text-lg font-semibold">
        {step === "verify" ? "Confirme que é você" : "Proteja a conta de dono"}
      </h2>
      {step === "enroll" && !enrollment && (
        <>
          <p className="text-sm text-muted-foreground">
            Esta conta vê os dados de todos os clientes. Para entrar, além da senha, ela usa um
            código de um aplicativo autenticador no seu celular, como o Google Authenticator.
          </p>
          <Button
            type="button"
            disabled={busy}
            onClick={() => void act(async () => setEnrollment(await startEnrollment()))}
          >
            {busy ? "Gerando…" : "Cadastrar o aplicativo"}
          </Button>
        </>
      )}
      {enrollment && (
        <>
          <p className="text-sm text-muted-foreground">
            1. No aplicativo, escolha adicionar uma conta e aponte a câmera para o código.
          </p>
          <img
            src={enrollment.qrCode}
            alt="Código QR para o aplicativo autenticador"
            width={200}
            height={200}
            className="mx-auto rounded-lg bg-white p-2"
          />
          <p className="text-sm text-muted-foreground">
            Sem câmera? Digite esta chave no aplicativo:{" "}
            <code className="break-all font-semibold text-primary">{enrollment.secret}</code>
          </p>
          <p className="text-sm text-muted-foreground">
            Guarde a chave num lugar seguro: ela recupera o acesso se você trocar de celular. Não
            mande para ninguém.
          </p>
        </>
      )}
      {askCode && (
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="painel-codigo">
              {enrollment ? "2. Digite o código de 6 números" : "Código do aplicativo autenticador"}
            </Label>
            <Input
              id="painel-codigo"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy || !code.trim()}>
            {busy ? "Conferindo…" : "Confirmar"}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="button" variant="outline" onClick={onSignOut}>
        Sair
      </Button>
    </div>
  );
}
