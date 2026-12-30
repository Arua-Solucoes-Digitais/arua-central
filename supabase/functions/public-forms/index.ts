// Edge Function dos formulários públicos. A lógica e os testes ficam em handler.ts.
// Segredo: TURNSTILE_SECRET (npx supabase secrets set). As chaves do Supabase já vêm no ambiente.
import { createHandler } from "./handler.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (r: Request) => Promise<Response>): void;
};

const need = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`falta ${name}`);
  return value;
};
const named = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as { default?: string };

Deno.serve(
  createHandler({
    url: need("SUPABASE_URL"),
    secretKey: named.default ?? need("SUPABASE_SERVICE_ROLE_KEY"),
    turnstileSecret: need("TURNSTILE_SECRET"),
    origins: ["https://aruasolucoes.com.br", "https://www.aruasolucoes.com.br"],
  }),
);
