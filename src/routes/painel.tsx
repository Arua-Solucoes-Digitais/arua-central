import { createFileRoute } from "@tanstack/react-router";
import { OwnerPanelPage } from "@/components/portal/OwnerPanel";

// Painel do dono (Área do cliente, fase 2). Só no navegador: depende do login guardado nele.
export const Route = createFileRoute("/painel")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Painel — Aruá" },
      { name: "description", content: "Acesso restrito da Aruá." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: OwnerPanelPage,
});
