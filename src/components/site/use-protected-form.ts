// Turnstile (antirrobô da Cloudflare) para os formulários públicos. O script só é carregado quando a pessoa
// vai mesmo enviar algo (`active`). Cada prova vale uma vez: depois de todo envio pedimos outra.
import { useCallback, useEffect, useRef } from "react";
import { sendForm, TURNSTILE_SITEKEY, type FormName, type FormResult } from "@/lib/public-forms";

type Turnstile = {
  render: (box: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const WAIT_MS = 20_000;
let loading: Promise<Turnstile> | undefined;

function load(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject());
    script.onerror = () => reject();
    document.head.append(script);
  }).catch((e: unknown) => {
    loading = undefined; // sem rede agora: a próxima tentativa carrega de novo
    throw e;
  });
  return loading;
}

export function useProtectedForm(form: FormName, active: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const token = useRef("");
  const waiting = useRef<((t: string) => void) | null>(null);

  useEffect(() => {
    if (!active) return;
    let gone = false;
    const settle = (t: string) => {
      token.current = t;
      waiting.current?.(t);
    };
    load().then(
      (turnstile) => {
        if (gone || !box.current) return;
        widget.current = turnstile.render(box.current, {
          sitekey: TURNSTILE_SITEKEY,
          action: form,
          appearance: "interaction-only", // só aparece quando a pessoa precisa clicar
          language: "pt-br",
          size: "flexible",
          callback: settle,
          "expired-callback": () => (token.current = ""),
          "error-callback": () => settle(""),
        });
      },
      () => settle(""),
    );
    return () => {
      gone = true;
      settle("");
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [active, form]);

  const submit = useCallback(
    async (fields: Record<string, unknown>): Promise<FormResult> => {
      const captcha =
        token.current ||
        (await new Promise<string>((resolve) => {
          const timer = setTimeout(() => resolve(""), WAIT_MS);
          waiting.current = (t) => {
            clearTimeout(timer);
            resolve(t);
          };
        }));
      waiting.current = null;
      token.current = "";
      const result: FormResult = captcha
        ? await sendForm(form, fields, captcha)
        : { ok: false, code: "captcha" };
      if (widget.current) window.turnstile?.reset(widget.current);
      return result;
    },
    [form],
  );

  return { box, submit };
}
