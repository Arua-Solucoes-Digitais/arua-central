// Peças pequenas e repetidas do painel do dono.
import type { ReactNode } from "react";
import { selectClass } from "@/components/admin/fields";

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
