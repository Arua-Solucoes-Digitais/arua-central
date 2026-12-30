import { createFileRoute } from "@tanstack/react-router";
import { AccessPage } from "@/components/portal/AccessPage";

// Pedido de acesso à Área do cliente e, com convite no endereço, criação da senha. Só no navegador: o código do
// convite vem depois do "#" e nunca chega ao servidor.
export const Route = createFileRoute("/cadastro")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Pedir acesso — Aruá" },
      { name: "description", content: "Pedido de acesso à Área do cliente da Aruá." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AccessPage,
});
