/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" only in the static demo build (npm run build:demo). */
  readonly VITE_ARUA_STATIC_DEMO?: string;
  readonly VITE_ARUA_PUBLIC_SITE?: string;
  /** Contact storage for the public site (see .env.example). Both are public values. */
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Turnstile widget key (public). Without it the forms fall back to WhatsApp. */
  readonly VITE_TURNSTILE_SITEKEY?: string;
}
