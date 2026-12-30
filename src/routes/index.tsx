import { useEffect } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { BadgePercent, Headset, MessageCircle, Zap } from "lucide-react";
import {
  contact,
  faq,
  hero,
  pains,
  plans,
  process,
  segments,
  services,
  testimonialTemplates,
  values,
  whatsappMessages,
} from "@/content/site";
import { aruaWhatsapp, whatsappLinkProps } from "@/lib/arua-whatsapp";
import { fetchShowcase } from "@/lib/api";
import { IS_PUBLIC_SITE } from "@/lib/demo-mode";
import { LogoSymbol, SoftWaves, Swoosh } from "@/components/site/Shapes";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { CommentsSection } from "@/components/site/CommentsSection";
import { ContactForm } from "@/components/site/ContactForm";
import { Reveal, RevealItem, RevealList } from "@/components/site/Motion";
import { SwipeItem, SwipeRow } from "@/components/site/SwipeRow";
import {
  ContactDetails,
  FaqList,
  hasContactDetails,
  Icon,
  PlanCards,
  SegmentCards,
  Section,
} from "@/components/site/Sections";

const valueIcons = {
  percent: BadgePercent,
  zap: Zap,
  whatsapp: MessageCircle,
  support: Headset,
} as const;

export const Route = createFileRoute("/")({
  loader: () => fetchShowcase(),
  // A lista sai sempre do banco: uma publicação no painel aparece já na próxima visita.
  headers: () => ({ "Cache-Control": "no-cache" }),
  head: () => ({
    meta: [
      { title: "Aruá Soluções Digitais — site, catálogo e pedidos pelo WhatsApp" },
      {
        name: "description",
        content:
          "Site ou catálogo próprio para lojas, restaurantes e hospedagens, com pedidos organizados pelo WhatsApp, redes sociais e suporte direto com quem desenvolve.",
      },
      { property: "og:title", content: "Aruá Soluções Digitais" },
      {
        property: "og:description",
        content: "Site ou catálogo próprio com pedidos organizados pelo WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  // O painel ainda fornece os depoimentos; os produtos da página inicial vêm de segments.
  const { testimonials: quotes } = Route.useLoaderData();
  const router = useRouter();
  // Depoimentos reais autorizados têm prioridade. Os modelos só aparecem fora do site público, para ver o
  // layout, ou depois de confirmados (confirmed: true). Os comentários aprovados vêm do Supabase.
  const templates = testimonialTemplates
    .filter((t) => t.confirmed || !IS_PUBLIC_SITE)
    .map((t) => ({
      id: t.id,
      author: t.author,
      role: t.role,
      quote: t.quote,
      project_slug: null,
      project_title: null,
      example: !t.confirmed,
    }));
  // Quem voltar a uma aba que já estava aberta vê a lista atualizada, sem recarregar.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void router.invalidate();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  return (
    <>
      <SiteHeader />
      <main id="conteudo">
        {/* PROPOSTA DE VALOR */}
        <section aria-labelledby="hero-title" className="relative overflow-hidden">
          <SoftWaves />
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-12 pt-10 md:grid-cols-[1.2fr_1fr] md:gap-10 md:py-24">
            <RevealList as="div" onMount>
              <RevealItem as="div" className="mb-4 flex items-center gap-3 md:mb-6">
                <span
                  aria-hidden="true"
                  className="h-[3px] w-8 shrink-0 rounded-full bg-accent md:w-10"
                />
                <p className="text-base font-bold uppercase tracking-[0.18em] text-primary sm:text-lg md:text-xl">
                  {hero.eyebrow.brand} <span className="text-accent">{hero.eyebrow.highlight}</span>
                </p>
              </RevealItem>
              <RevealItem as="div">
                <h1
                  id="hero-title"
                  className="text-[2.1rem] font-semibold leading-tight text-primary sm:text-5xl"
                >
                  {hero.title}
                </h1>
              </RevealItem>
              <RevealItem as="div">
                <p className="mt-4 text-lg font-light text-muted-foreground md:mt-5">
                  {hero.subtitle}
                </p>
              </RevealItem>
              <RevealItem
                as="div"
                className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap md:mt-8"
              >
                <a
                  href={aruaWhatsapp(whatsappMessages.hero)}
                  {...whatsappLinkProps}
                  data-track="hero-whatsapp"
                  className="tap flex min-h-12 sm:whitespace-nowrap items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-center font-semibold text-primary-foreground shadow-soft transition-opacity hover:opacity-90"
                >
                  <MessageCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
                  {hero.primaryCta}
                </a>
                <a
                  href="#projetos"
                  data-track="hero-produtos"
                  className="tap flex min-h-12 sm:whitespace-nowrap items-center justify-center rounded-full border border-border bg-background px-6 py-3 font-semibold text-primary transition-colors hover:bg-secondary"
                >
                  {hero.secondaryCta}
                </a>
              </RevealItem>
            </RevealList>
            <Reveal onMount delay={0.35} className="flex flex-col items-center gap-5 md:gap-8">
              <LogoSymbol className="w-32 max-w-full sm:w-56 md:w-72" />
              <p className="text-center text-xl font-light italic leading-snug text-primary md:text-2xl">
                Inovação com harmonia, soluções com{" "}
                <strong className="font-semibold text-accent">propósito.</strong>
                <Swoosh className="mx-auto mt-2 w-40 md:w-48" />
              </p>
            </Reveal>
          </div>
        </section>

        {/* PROBLEMAS */}
        <Section id="problemas" title={pains.title} tone="muted">
          <RevealList as="ul" className="grid gap-3 sm:grid-cols-2">
            {pains.items.map((item) => (
              <RevealItem
                key={item}
                className="rounded-2xl border border-border bg-card p-5 text-lg text-primary shadow-soft"
              >
                {item}
              </RevealItem>
            ))}
          </RevealList>
        </Section>

        {/* VALORES */}
        <section
          id="sobre"
          aria-labelledby="valores-title"
          className="bg-primary py-14 text-primary-foreground md:py-16"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 lg:grid-cols-[1fr_1.4fr]">
            <Reveal>
              <h2 id="valores-title" className="text-3xl font-normal leading-tight sm:text-4xl">
                {values.title}
                <br />
                <span className="font-semibold text-accent">{values.titleHighlight}</span>
              </h2>
              <span aria-hidden="true" className="my-5 block h-0.5 w-20 bg-accent" />
              <p className="font-light opacity-85">{values.text}</p>
            </Reveal>
            <RevealList className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {values.items.map((v) => {
                const ValueIcon = valueIcons[v.icon as keyof typeof valueIcons];
                return (
                  <RevealItem
                    key={v.title}
                    className="flex flex-col gap-3 rounded-2xl border border-primary-foreground/15 p-5"
                  >
                    <ValueIcon
                      aria-hidden="true"
                      className="h-8 w-8 text-accent"
                      strokeWidth={1.6}
                    />
                    <h3 className="text-lg font-semibold">{v.title}</h3>
                    <p className="text-sm font-light opacity-85">{v.text}</p>
                  </RevealItem>
                );
              })}
            </RevealList>
          </div>
        </section>

        {/* DESTAQUES DOS SERVIÇOS */}
        <Section id="servicos" title={services.title} intro={services.intro} tone="muted">
          <SwipeRow label={services.title} desktop="md:grid-cols-2 lg:grid-cols-4">
            {services.groups.map((s) => (
              <SwipeItem
                key={s.id}
                className="flex-col rounded-2xl border border-border bg-card p-6 shadow-soft"
              >
                <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-brand-gradient text-primary-foreground">
                  <Icon name={s.icon} className="h-6 w-6" />
                </span>
                <h3 className="text-lg font-semibold text-primary">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
              </SwipeItem>
            ))}
          </SwipeRow>
          <Link
            to="/servicos"
            data-track="home-servicos"
            className="mt-8 inline-block font-semibold text-primary underline underline-offset-4"
          >
            {services.more}
          </Link>
        </Section>

        {/* PRODUTOS ARUÁ: por tipo de negócio, com exemplos reais (src/content/site.ts → segments) */}
        <Section id="projetos" title={segments.title} intro={segments.intro}>
          <SegmentCards />
          <Link
            to="/portfolio"
            data-track="home-portfolio"
            className="mt-8 inline-block font-semibold text-primary underline underline-offset-4"
          >
            {segments.allCta}
          </Link>
        </Section>

        {/* PROVA SOCIAL: depoimentos reais ou modelos já confirmados */}
        <CommentsSection quotes={quotes} templates={templates} />

        {/* PLANOS (RESUMO) */}
        <Section id="planos" title={plans.title} intro={plans.intro} tone="muted">
          <PlanCards />
          <p className="mt-6 text-sm text-muted-foreground">{plans.note}</p>
          <Link
            to="/planos"
            data-track="home-planos"
            className="mt-4 inline-block font-semibold text-primary underline underline-offset-4"
          >
            {plans.more}
          </Link>
        </Section>

        {/* PROCESSO DE IMPLANTAÇÃO */}
        <section
          id="como-trabalhamos"
          aria-labelledby="processo-title"
          className="bg-primary py-14 text-primary-foreground md:py-20"
        >
          <div className="mx-auto max-w-6xl px-4">
            <Reveal>
              <span
                aria-hidden="true"
                className="mb-4 block h-1 w-12 rounded-full bg-brand-gradient"
              />
              <h2 id="processo-title" className="text-3xl font-bold sm:text-4xl">
                {process.title}
              </h2>
              <p className="mt-3 max-w-2xl text-lg opacity-80">{process.intro}</p>
            </Reveal>
            <div className="mt-8 md:mt-10">
              <SwipeRow
                label={process.title}
                as="ol"
                tone="dark"
                desktop="md:grid-cols-2 lg:grid-cols-5"
              >
                {process.steps.map((s, i) => (
                  <SwipeItem
                    key={s.title}
                    className="flex-col rounded-2xl border border-primary-foreground/15 p-6"
                  >
                    <span className="font-display text-3xl font-bold text-highlight">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                    <p className="mt-2 text-sm opacity-80">{s.description}</p>
                  </SwipeItem>
                ))}
              </SwipeRow>
            </div>
            <p className="mt-8 font-medium text-highlight">{process.deadline}</p>
          </div>
        </section>

        {/* PERGUNTAS FREQUENTES */}
        <Section id="perguntas" title={faq.title} tone="muted">
          <FaqList limit={6} />
          <Link
            to="/suporte"
            data-track="home-mais-perguntas"
            className="mt-6 inline-block font-semibold text-primary underline underline-offset-4"
          >
            {faq.more}
          </Link>
        </Section>

        {/* CONTATO */}
        <section
          id="contato"
          aria-labelledby="contato-title"
          className="scroll-mt-20 py-14 md:py-20"
        >
          <div className="mx-auto grid max-w-6xl gap-12 px-4 lg:grid-cols-[1.5fr_1fr]">
            <Reveal>
              <span
                aria-hidden="true"
                className="mb-4 block h-1 w-12 rounded-full bg-brand-gradient"
              />
              <h2 id="contato-title" className="text-3xl font-bold text-primary sm:text-4xl">
                {contact.title}
              </h2>
              <p className="mt-3 text-lg text-muted-foreground">{contact.intro}</p>
              <a
                href={aruaWhatsapp(whatsappMessages.closing)}
                {...whatsappLinkProps}
                data-track="fechamento-whatsapp"
                className="tap mb-8 mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-soft transition-opacity hover:opacity-90"
              >
                <MessageCircle aria-hidden="true" className="h-5 w-5" />
                {contact.closingCta}
              </a>
              <ContactForm />
            </Reveal>
            <ContactAside />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function ContactAside() {
  if (!hasContactDetails()) return null;
  return (
    <div aria-labelledby="contato-info" className="h-fit rounded-2xl bg-secondary p-6">
      <h3 id="contato-info" className="mb-4 text-lg font-semibold text-primary">
        {contact.infoTitle}
      </h3>
      <ContactDetails />
    </div>
  );
}
