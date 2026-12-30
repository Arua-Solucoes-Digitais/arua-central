// Partes comuns do Worker "arua-avisos": ambiente e chamada ao banco.
export type Mail = {
  to: string;
  from: { email: string; name: string };
  subject: string;
  text: string;
};

export type Env = {
  EMAIL: { send(mail: Mail): Promise<unknown> };
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  NOTICE_KEY: string;
  OWNER_EMAIL: string;
};

export async function rpc(env: Env, name: string, args: object): Promise<Response> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key: env.NOTICE_KEY, ...args }),
  });
  // O corpo do erro fica fora do registro: pode conter dados.
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r;
}
