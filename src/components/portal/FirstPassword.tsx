import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePassword } from "@/lib/portal/api";
import { messageOf } from "./use-load";

// Primeiro acesso do dono: a senha provisória precisa ser trocada antes de cadastrar o segundo fator.
export function FirstPassword({
  email,
  onDone,
  onSignOut,
}: {
  email: string;
  onDone: () => void;
  onSignOut: () => void;
}) {
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await changePassword(password, repeated);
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
      <h2 className="text-lg font-semibold">Crie a sua senha</h2>
      <p id="senha-ajuda" className="text-sm text-muted-foreground">
        A senha provisória deixa de valer. Use pelo menos 10 caracteres e não repita a de outro
        serviço. Ninguém da Aruá consegue ver a senha que você criar.
      </p>
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <div className="grid gap-1.5">
        <Label htmlFor="senha-nova">Nova senha</Label>
        <Input
          id="senha-nova"
          type="password"
          autoComplete="new-password"
          aria-describedby="senha-ajuda"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="senha-repetida">Repita a nova senha</Label>
        <Input
          id="senha-repetida"
          type="password"
          autoComplete="new-password"
          value={repeated}
          onChange={(e) => setRepeated(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || !password || !repeated}>
        {busy ? "Salvando…" : "Salvar nova senha"}
      </Button>
      <Button type="button" variant="outline" onClick={onSignOut}>
        Sair
      </Button>
    </form>
  );
}
