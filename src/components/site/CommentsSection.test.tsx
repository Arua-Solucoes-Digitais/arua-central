// Aba de comentários do site: nada inventado, nada gravado sem autorização, tudo aprovado antes de aparecer.
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommentsSection } from "./CommentsSection";

// O comentário só vira rede quando o site tem o banco ligado: aqui o banco é simulado.
vi.mock("@/lib/comments-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/comments-store")>()),
  COMMENTS_ENABLED: true,
}));

beforeEach(() => {
  window.turnstile = {
    render: (_, o) => {
      const deliver = o["callback"] as (t: string) => void;
      deliver("prova");
      window.turnstile!.reset = () => deliver("prova");
      return "w1";
    },
    reset: () => {},
    remove: () => {},
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Props = Parameters<typeof CommentsSection>[0];

async function open(props: Partial<Props> = {}) {
  const root = createRootRoute();
  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <CommentsSection quotes={[]} templates={[]} enabled {...props} />,
  });
  const router = createRouter({
    routeTree: root.addChildren([home]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const tab = (name: string) => screen.getByRole("tab", { name });
const showForm = async () => {
  // O Radix abre a aba no mousedown, como um clique de verdade.
  await act(async () => {
    fireEvent.mouseDown(tab("Deixar um comentário"), { button: 0 });
  });
};
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = () => {
  type(/Seu nome/, "Marina Souza");
  type(/Sua empresa/, "Loja da Marina");
  type(/Seu comentário/, "Os pedidos chegam organizados no WhatsApp e ficou fácil responder.");
};

describe("aba de comentários", () => {
  it("sem nenhum comentário mostra um convite, não uma frase inventada", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => json([]));
    await open();
    expect(screen.getByText("Os primeiros comentários aparecem aqui.")).toBeInTheDocument();
    expect(screen.queryByRole("blockquote")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Nome do cliente/);
  });

  it("mostra os comentários aprovados que vieram do banco, depois dos depoimentos do painel", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      json([
        { id: "c1", name: "Ana", company: "Pousada Ana", comment: "Reservas chegam completas." },
      ]),
    );
    await open({
      quotes: [
        {
          id: "q1",
          author: "Beto",
          role: "Restaurante",
          quote: "Cardápio online funciona.",
          project_slug: null,
          project_title: null,
        },
      ],
    });
    await waitFor(() => expect(screen.getByText(/Reservas chegam completas/)).toBeInTheDocument());
    const text = document.body.textContent ?? "";
    expect(text.indexOf("Cardápio online funciona")).toBeLessThan(
      text.indexOf("Reservas chegam completas"),
    );
    expect(screen.getByText("Pousada Ana")).toBeInTheDocument();
  });

  it("uma falha do banco deixa a seção de pé, só sem comentários", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("sem rede"));
    await open();
    expect(screen.getByText("Os primeiros comentários aparecem aqui.")).toBeInTheDocument();
  });

  it("sem banco ligado, a aba de comentar leva ao WhatsApp e nada é enviado", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await open({ enabled: false });
    await showForm();
    expect(screen.getByRole("link", { name: "WhatsApp" }).getAttribute("href")).toMatch(
      /^https:\/\/wa\.me\/5538999636208/,
    );
    expect(screen.queryByLabelText(/Seu comentário/)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("não envia sem nome, com comentário curto ou sem a autorização", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => json([]));
    await open();
    await showForm();
    const send = () => fireEvent.click(screen.getByRole("button", { name: "Enviar comentário" }));
    send();
    expect(screen.getByRole("alert")).toHaveTextContent("Informe o seu nome.");
    type(/Seu nome/, "Marina");
    type(/Seu comentário/, "curto");
    send();
    expect(screen.getByRole("alert")).toHaveTextContent("Escreva entre 10 e 600");
    type(/Seu comentário/, "Este comentário tem tamanho suficiente.");
    send();
    expect(screen.getByRole("alert")).toHaveTextContent("Marque a autorização");
    expect(fetchSpy.mock.calls.filter(([u]) => String(u).includes("public-forms"))).toHaveLength(0);
  });

  it("envia autorizado, uma vez só, e avisa que passa por aprovação", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((url) =>
        String(url).includes("public-forms")
          ? Promise.resolve(new Response("{}", { status: 200 }))
          : json([]),
      );
    await open();
    await showForm();
    fill();
    fireEvent.click(screen.getByLabelText(/Autorizo a Aruá a publicar/));
    const send = screen.getByRole("button", { name: "Enviar comentário" });
    await act(async () => {
      fireEvent.click(send);
      fireEvent.click(send); // clique repetido
    });
    expect(await screen.findByRole("status")).toHaveTextContent("depois que a Aruá aprovar");
    const calls = fetchSpy.mock.calls.filter(([u]) => String(u).includes("public-forms"));
    expect(calls).toHaveLength(1);
    expect(JSON.parse(String(calls[0]![1]!.body))).toMatchObject({
      form: "comment",
      captcha: "prova",
      name: "Marina Souza",
      company: "Loja da Marina",
      consent: true,
      website: "",
    });
  });

  it("mostra o aviso certo quando o limite de envios é atingido ou o envio falha", async () => {
    let reply: () => Promise<Response> = () => json({ code: "limit" }, 429);
    vi.spyOn(globalThis, "fetch").mockImplementation((url) =>
      String(url).includes("public-forms") ? reply() : json([]),
    );
    await open();
    await showForm();
    fill();
    fireEvent.click(screen.getByLabelText(/Autorizo a Aruá a publicar/));
    const send = () => fireEvent.click(screen.getByRole("button", { name: "Enviar comentário" }));
    await act(async () => send());
    expect(await screen.findByRole("alert")).toHaveTextContent("Recebemos comentários demais");
    reply = () => Promise.reject(new Error("sem rede"));
    await act(async () => send());
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível enviar agora"),
    );
  });
});
