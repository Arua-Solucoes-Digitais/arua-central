import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { testimonials, whatsappMessages } from "@/content/site";
import { aruaWhatsapp, whatsappLinkProps } from "@/lib/arua-whatsapp";
import {
  COMMENT_LIMITS,
  COMMENTS_ENABLED,
  commentProblem,
  fetchApprovedComments,
  type ApprovedComment,
} from "@/lib/comments-store";
import type { PublicTestimonial } from "@/lib/schemas";
import { Section, TestimonialList } from "./Sections";
import { useProtectedForm } from "./use-protected-form";

type Card = PublicTestimonial & { example?: boolean };

const fromComment = (c: ApprovedComment): Card => ({
  id: `comentario-${c.id}`,
  author: c.name,
  role: c.company,
  quote: c.comment,
  project_slug: null,
  project_title: null,
});

// Seção "Quem já vende melhor com a Aruá": depoimentos reais cadastrados na Área restrita primeiro, depois os
// comentários aprovados e os modelos já confirmados. Sem nenhum, mostra um convite, nunca uma frase inventada.
export function CommentsSection({
  quotes,
  templates,
  enabled = COMMENTS_ENABLED,
}: {
  quotes: PublicTestimonial[];
  templates: Card[];
  enabled?: boolean;
}) {
  const [approved, setApproved] = useState<ApprovedComment[]>([]);
  useEffect(() => {
    if (enabled) void fetchApprovedComments().then(setApproved);
  }, [enabled]);

  const items: Card[] = [...quotes, ...approved.map(fromComment), ...templates];

  return (
    <Section id="depoimentos" title={testimonials.title} intro={testimonials.intro}>
      <Tabs defaultValue="ver">
        <TabsList className="mb-6 h-11">
          <TabsTrigger value="ver" className="min-h-9 px-4">
            O que dizem
          </TabsTrigger>
          <TabsTrigger value="comentar" className="min-h-9 px-4">
            Deixar um comentário
          </TabsTrigger>
        </TabsList>
        <TabsContent value="ver">
          {items.length > 0 ? (
            <TestimonialList items={items} />
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-primary md:p-8">
              <p className="text-lg font-semibold">Os primeiros comentários aparecem aqui.</p>
              <p className="mt-2 max-w-2xl text-muted-foreground">
                {enabled
                  ? "É cliente da Aruá? Conte como foi trabalhar com a gente. Os comentários passam por aprovação antes de aparecer."
                  : "É cliente da Aruá? Conte como foi trabalhar com a gente."}
              </p>
            </div>
          )}
        </TabsContent>
        <TabsContent value="comentar">
          {enabled ? (
            <CommentForm />
          ) : (
            <p className="max-w-2xl text-muted-foreground">
              Para deixar um comentário, fale com a gente pelo{" "}
              <a
                className="text-primary underline underline-offset-4"
                href={aruaWhatsapp(whatsappMessages.comment)}
                {...whatsappLinkProps}
              >
                WhatsApp
              </a>
              .
            </p>
          )}
        </TabsContent>
      </Tabs>
    </Section>
  );
}

const MESSAGES = {
  name: "Informe o seu nome.",
  comment: `Escreva entre ${COMMENT_LIMITS.minComment} e ${COMMENT_LIMITS.maxComment} caracteres.`,
  consent: "Marque a autorização para enviar.",
  limit: "Recebemos comentários demais agora. Tente de novo mais tarde.",
  captcha: "Não foi possível confirmar que não é um robô. Recarregue a página e tente de novo.",
  error: "Não foi possível enviar agora. Tente de novo em instantes.",
} as const;

function CommentForm() {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [comment, setComment] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<keyof typeof MESSAGES | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  // Um ref, e não o estado: dois cliques seguidos chegam antes de o estado atualizar.
  const busy = useRef(false);
  const { box, submit } = useProtectedForm("comment", consent);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const problem = commentProblem({ name, comment });
    if (problem) return setError(problem);
    if (!consent) return setError("consent");
    setError(null);
    busy.current = true;
    setState("sending");
    const result = await submit({
      name: name.trim(),
      company: company.trim(),
      comment: comment.trim(),
      consent: true,
      website,
    });
    if (result.ok) return setState("done");
    busy.current = false;
    setState("idle");
    const { code } = result;
    setError(
      code === "limit" || code === "captcha" ? code : code === "invalid" ? "comment" : "error",
    );
  }

  if (state === "done") {
    return (
      <p
        role="status"
        className="rounded-xl border border-highlight bg-secondary p-6 font-medium text-primary"
      >
        Obrigado! Seu comentário será publicado depois que a Aruá aprovar.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="relative grid max-w-2xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="comentario-nome">Seu nome *</Label>
          <Input
            id="comentario-nome"
            autoComplete="name"
            maxLength={COMMENT_LIMITS.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="comentario-empresa">Sua empresa (opcional)</Label>
          <Input
            id="comentario-empresa"
            autoComplete="organization"
            maxLength={COMMENT_LIMITS.company}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="comentario-texto">Seu comentário *</Label>
        <Textarea
          id="comentario-texto"
          rows={5}
          maxLength={COMMENT_LIMITS.maxComment}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {comment.trim().length}/{COMMENT_LIMITS.maxComment}
        </p>
      </div>
      {/* Campo-armadilha contra robôs: invisível e fora da navegação por teclado. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="comentario-site">Não preencha</label>
        <input
          id="comentario-site"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>
      <div className="flex items-start gap-2">
        <input
          id="comentario-consent"
          type="checkbox"
          className="mt-1 h-4 w-4 shrink-0 accent-primary"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <Label
          htmlFor="comentario-consent"
          className="font-normal leading-snug text-muted-foreground"
        >
          Autorizo a Aruá a publicar meu nome e meu comentário no site, depois de aprovar. Veja a{" "}
          <Link to="/privacidade" className="text-primary underline">
            Política de Privacidade
          </Link>
          .
        </Label>
      </div>
      <div ref={box} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {MESSAGES[error]}
        </p>
      )}
      <Button type="submit" size="lg" disabled={state === "sending"} className="w-full sm:w-auto">
        {state === "sending" ? "Enviando..." : "Enviar comentário"}
      </Button>
    </form>
  );
}
