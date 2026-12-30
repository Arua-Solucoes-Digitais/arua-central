import { useCallback, useEffect, useRef, useState } from "react";

export const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Não foi possível concluir agora. Tente de novo.";

/** Carrega dados de novo quando `key` muda ou quando reload() é chamado. Respostas atrasadas são descartadas. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0);

  const reload = useCallback(() => {
    const mine = ++turn.current;
    setLoading(true);
    setError("");
    latest.current().then(
      (value) => {
        if (mine !== turn.current) return;
        setData(value);
        setLoading(false);
      },
      (e: unknown) => {
        if (mine !== turn.current) return;
        setData(undefined);
        setError(messageOf(e));
        setLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    reload();
    return () => {
      turn.current++;
    };
  }, [reload, key]);

  return { data, error, loading, reload };
}

/** Roda uma ação, mostra o resultado e recarrega a lista. */
export function useAction(reload: () => void) {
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

/** No celular o detalhe abre abaixo da lista: leva a tela até ele. */
export function useScrollIntoViewOnMobile<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches)
      ref.current?.scrollIntoView({ block: "start" });
  }, []);
  return ref;
}
