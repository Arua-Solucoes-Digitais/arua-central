// =====================================================================
// TEXTOS DO SITE DA ARUÁ — edite aqui para mudar o conteúdo das páginas.
// Itens marcados com "A DEFINIR" ainda precisam do texto real da Aruá.
// Itens marcados com "A CONFERIR" foram montados a partir do mapa mental; confirme antes de publicar.
// Regra da marca: nada de números, clientes ou depoimentos inventados.
// Projetos, sistemas no ar e depoimentos vêm do banco (Área restrita), não daqui.
// =====================================================================

// "Em breve": usado no que ainda não está disponível (produtos e partes da Área do cliente).
// Os planos têm preço público desde 26/11/2026; fora deles, o site não mostra valores.
export const COMING_SOON = "Em breve";

export const navigation = {
  menuLabel: "Abrir menu",
  title: "Menu",
  // Menu do topo: só o essencial, para o visitante focar na ação principal.
  items: [
    { href: "/#projetos", label: "Produtos" },
    { href: "/planos", label: "Planos" },
    { href: "/portfolio", label: "Portfólio" },
  ],
  // Links secundários, no rodapé.
  footer: [
    { href: "/servicos", label: "Serviços" },
    { href: "/aplicacoes", label: "Aplicações personalizadas" },
    { href: "/area-do-cliente", label: "Área do cliente" },
    { href: "/suporte", label: "Suporte" },
    { href: "/privacidade", label: "Política de Privacidade" },
  ],
  restricted: "Área restrita",
  cta: "Falar no WhatsApp",
};

// Botão flutuante de contato (aparece depois de rolar a página e some perto do formulário).
// Com WhatsApp preenchido em contactInfo, abre a conversa; sem ele, leva ao formulário.
export const floatingContact = {
  whatsappLabel: "Conversar no WhatsApp",
  whatsappMessage: "Olá! Vim pelo site da Aruá e quero conversar sobre um projeto.",
  quoteLabel: "Pedir orçamento",
};

// Mensagens que já vão escritas no WhatsApp, conforme o botão clicado. O link é montado em
// src/lib/arua-whatsapp.ts, com o número de contactInfo.
export const whatsappMessages = {
  general: "Olá! Vim pelo site da Aruá e quero conversar sobre um projeto.",
  hero: "Olá! Vim pelo site da Aruá e quero uma solução para o meu negócio.",
  plan: (name: string) => `Olá! Vim pelo site da Aruá e tenho interesse no plano ${name}.`,
  project: (title: string) => `Olá! Vi "${title}" no site da Aruá e quero uma solução parecida.`,
  segment: (audience: string) =>
    `Olá! Vim pelo site da Aruá. Tenho ${audience.toLowerCase()} e quero uma solução parecida.`,
  ticket: (subject: string) =>
    `Olá! Sou cliente da Aruá e abri um chamado na Área do cliente: "${subject}".`,
  comment: "Olá! Sou cliente da Aruá e quero deixar um comentário.",
  closing: "Olá! Vim pelo site da Aruá e quero conversar sobre o meu negócio.",
};

export const brand = {
  name: "Aruá",
  subtitle: "Soluções Digitais",
  slogan: "Inovação com harmonia, soluções com propósito.",
  tagline: "Tecnologia que conecta pessoas e possibilidades",
};

// Contato direto. Campos vazios não aparecem no site.
export const contactInfo = {
  whatsapp: "5538999636208", // WhatsApp comercial da Aruá (confirmado em 26/11/2026)
  email: "", // A DEFINIR: exemplo contato@arua.com.br
  address: "", // A DEFINIR: cidade/UF ou endereço comercial
  instagram: "arua.digital", // usuário sem @
  facebook: "https://www.facebook.com/profile.php?id=61596624517496",
  hours: "", // A DEFINIR: exemplo "Segunda a sexta, das 9h às 18h"
};

// Faixa escura com os diferenciais, na linguagem de quem vende: dor e bolso do comerciante local.
export const values = {
  title: "Transformando ideias",
  titleHighlight: "em soluções reais.",
  text: "Sites, catálogos e pedidos pelo WhatsApp para o comércio local. Você fala direto com quem desenvolve.",
  items: [
    {
      icon: "percent",
      title: "Sem taxas por venda",
      text: "O lucro é seu, sem comissões de aplicativos de terceiros. A Aruá não cobra percentual dos seus pedidos.",
    },
    {
      icon: "zap",
      title: "Entrega ágil em dias",
      text: "Seu sistema ou site no ar rapidamente, sem esperar meses por agências tradicionais.",
    },
    {
      icon: "whatsapp",
      title: "Pedido pronto no WhatsApp",
      text: "Seu cliente escolhe os itens no catálogo e o pedido chega organizado para você.",
    },
    {
      icon: "support",
      title: "Suporte humano direto",
      text: "Atendimento rápido com quem realmente desenvolveu a sua solução.",
    },
  ],
};

export const hero = {
  // Marca em destaque acima do título: "Aruá" + o que a empresa entrega.
  eyebrow: { brand: "Aruá", highlight: "Soluções Digitais" },
  title: "Seu negócio com um sistema próprio para vender.",
  subtitle:
    "Tenha seu site ou catálogo digital, receba pedidos organizados pelo WhatsApp e fortaleça a presença do seu negócio com suporte humano direto.",
  primaryCta: "Quero uma solução para meu negócio",
  secondaryCta: "Conhecer os produtos",
};

export const pains = {
  title: "Reconhece alguma dessas?",
  items: [
    "O cliente pergunta o preço e espera pela resposta.",
    "O pedido chega pela metade e vira uma conversa longa.",
    "O perfil fica semanas parado.",
    "Quem comprou uma vez nunca mais é lembrado.",
  ],
};

export type Item = { title: string; description: string };
export type ServiceGroup = {
  id: string;
  icon: string;
  title: string;
  description: string;
  items: string[];
};

export const services: { title: string; intro: string; more: string; groups: ServiceGroup[] } = {
  title: "Serviços",
  intro: "Tudo o que sua empresa precisa para existir, aparecer e vender no digital.",
  more: "Ver todos os serviços",
  groups: [
    {
      id: "sites",
      icon: "code",
      title: "Sites e aplicações",
      description:
        "Sua empresa na internet, com página própria e ferramentas que facilitam o dia a dia.",
      items: ["Sites institucionais", "Lojas virtuais", "Aplicações personalizadas"],
    },
    {
      id: "social",
      icon: "megaphone",
      title: "Social media",
      description: "Redes sociais ativas e com estratégia, para atrair e manter clientes.",
      items: ["Gestão de redes", "Produção de conteúdo", "Campanhas de anúncios"],
    },
    {
      id: "audiovisual",
      icon: "camera",
      title: "Produção audiovisual",
      description:
        "Imagens que mostram seu negócio como ele é, prontas para o site e para as redes.",
      items: ["Fotos e vídeos", "Reels e edição"],
    },
    {
      id: "manutencao",
      icon: "wrench",
      title: "Manutenção e suporte",
      description: "Seu site e seus sistemas no ar, seguros e atualizados, sem você se preocupar.",
      items: ["Atualizações", "Hospedagem", "Monitoramento"],
    },
  ],
};

// Produtos na página inicial, pelo tipo de negócio. Cada um tem um exemplo real funcionando.
// Os produtos cadastrados na Área restrita continuam no Portfólio.
export const segments = {
  title: "Produtos Aruá",
  intro: "Escolha pelo seu tipo de negócio e veja um exemplo funcionando antes de conversar.",
  problemLabel: "O problema",
  solutionLabel: "A solução",
  cta: "Quero uma solução parecida",
  items: [
    {
      id: "lojas",
      audience: "Loja de roupas ou comércio local",
      product: "Aruá E-commerce",
      problem: "Vender só por mensagem deixa os pedidos soltos, sem catálogo e sem preço claro.",
      solution:
        "Catálogo com sacola: o cliente escolhe as peças e o pedido chega pronto no seu WhatsApp, com painel para você editar preços e estoque.",
      image: "/produtos/loja.webp",
      imageAlt: "Vitrine de demonstração de uma loja de joias em prata",
      examples: [
        {
          label: "Ver exemplo de loja",
          href: "https://arua-street98-demo.aruasolucoes.workers.dev/",
        },
      ],
    },
    {
      id: "restaurantes",
      audience: "Restaurante ou lanchonete",
      product: "Site com cardápio e pedido online",
      problem:
        "O cliente não acha o cardápio e os pedidos chegam espalhados entre WhatsApp e telefone.",
      solution:
        "Página com cardápio em destaque e um caminho direto para o pedido. O Tlim, nossa central de pedidos, está em desenvolvimento.",
      image: "/produtos/restaurante.webp",
      imageAlt: "Página de exemplo de uma hamburgueria com o cardápio em destaque",
      examples: [
        { label: "Ver exemplo de restaurante", href: "/exemplos/restaurante" },
        { label: "Conhecer o Tlim", href: "/demonstracoes/tlim" },
      ],
    },
    {
      id: "hospedagens",
      audience: "Pousada ou hospedagem",
      product: "Site para hospedagem",
      problem: "Os pedidos de reserva chegam soltos, sem datas, número de hóspedes ou acomodação.",
      solution:
        "Página da hospedagem com pedido de reserva completo, que chega pronto no seu WhatsApp para você responder.",
      image: "/produtos/hospedagem.webp",
      imageAlt: "Página de exemplo de uma pousada com o formulário de pedido de reserva",
      examples: [{ label: "Ver exemplo de pousada", href: "/exemplos/pousada" }],
    },
  ],
  allCta: "Ver todo o portfólio",
};

// Informações extras dos cards do Portfólio, pelo endereço (slug) do projeto cadastrado no painel.
// Projeto sem entrada aqui aparece só com o que veio do painel.
export const projectDetails: Record<
  string,
  { audience: string; image?: string; imageAlt?: string }
> = {
  tlim: {
    audience: "Restaurantes, lanchonetes e delivery",
    image: "/produtos/tlim.webp",
    imageAlt: "Tela de demonstração do Tlim com o cardápio online",
  },
  "arua-site-restaurante": {
    audience: "Restaurantes e lanchonetes",
    image: "/produtos/restaurante.webp",
    imageAlt: "Página de exemplo de uma hamburgueria",
  },
  "arua-ecommerce": {
    audience: "Lojas de roupas e comércio local",
    image: "/produtos/loja.webp",
    imageAlt: "Vitrine de demonstração de uma loja de joias em prata",
  },
};

// Os projetos em si são cadastrados na Área restrita (/admin), não aqui.
export const baseProjects = {
  title: "Produtos Aruá",
  intro: "Soluções prontas da Aruá que você pode conhecer funcionando de verdade.",
  demoCta: "Ver demonstração",
  liveCta: "Abrir sistema ao vivo",
  detailsCta: "Conhecer o projeto",
  similarCta: "Quero uma solução parecida",
  audienceLabel: "Para",
  allCta: "Ver todo o portfólio",
  empty: "Em breve, novos projetos por aqui.",
  page: {
    back: "Voltar para o portfólio",
    client: "Cliente",
    problem: "O problema que resolve",
    features: "Principais funcionalidades",
    results: "Resultados",
    live: "Funcionando ao vivo",
    testimonials: "O que dizem",
    contactTitle: "Quer usar no seu negócio?",
    contactText:
      "Conte como você trabalha hoje e vemos juntos se esta solução faz sentido para você.",
    contactCta: "Falar com a Aruá",
    previewNotice:
      "Pré-visualização: esta página ainda não está publicada, e só quem está conectado ao painel consegue vê-la.",
  },
};

// Valores informados pela Aruá no mapa mental. Preço sempre "a partir de" quando depende do escopo.
export type Plan = {
  id: string;
  name: string;
  setup: string;
  price: string;
  period: string;
  summary: string;
  includes: string[];
};

export const plans: {
  title: string;
  intro: string;
  note: string;
  more: string;
  cta: string;
  ctaNote: string;
  items: Plan[];
  comparison: { title: string; rows: { label: string; plans: boolean[] }[] };
} = {
  title: "Planos",
  intro:
    "Escolha o tamanho certo para o momento da sua empresa. Você pode mudar de plano quando precisar.", // A CONFERIR: troca de plano a qualquer momento
  note: "A implantação é paga uma vez. Verba de anúncios, domínio e integrações são à parte. A quantidade de publicações e de sessões é definida na proposta.",
  more: "Comparar planos",
  cta: "Quero este plano",
  ctaNote: "Abre o WhatsApp com o plano escolhido na mensagem.",
  items: [
    {
      id: "essencial",
      name: "Essencial",
      setup: "Implantação: R$ 490",
      price: "R$ 149",
      period: "/mês",
      summary: "Para organizar o pedido e estar na internet com um caminho direto para o WhatsApp.",
      includes: [
        "Site ou catálogo próprio no ar",
        "Pedidos ilimitados direto no WhatsApp",
        "Hospedagem, segurança e suporte inclusos",
        "Painel simples para editar preços e itens",
      ],
    },
    {
      id: "negocio-redes",
      name: "Negócio + Redes",
      setup: "Implantação: R$ 690",
      price: "R$ 649",
      period: "/mês",
      summary: "Para quem, além de receber pedidos, precisa aparecer.",
      includes: [
        "Tudo do plano Essencial",
        "Gestão estratégica de Instagram e Facebook",
        "Calendário de postagens para atrair clientes locais",
        "Relatório mensal de resultados",
      ],
    },
    {
      id: "profissional",
      name: "Digital Profissional",
      setup: "Implantação: sob proposta",
      price: "R$ 1.149",
      period: "/mês",
      summary: "Conteúdo com fotos e vídeos próprios e relatório para acompanhar.",
      includes: [
        "Tudo do plano Negócio + Redes",
        "Produção de fotos e vídeos profissionais no local",
        "Campanhas e criativos focados em vendas",
        "Acompanhamento prioritário",
      ],
    },
  ],
  comparison: {
    title: "Comparativo de planos",
    rows: [
      { label: "Site ou catálogo próprio no ar", plans: [true, true, true] },
      { label: "Pedidos ilimitados direto no WhatsApp", plans: [true, true, true] },
      { label: "Hospedagem, segurança e suporte", plans: [true, true, true] },
      { label: "Painel simples para editar preços e itens", plans: [true, true, true] },
      { label: "Gestão de Instagram e Facebook", plans: [false, true, true] },
      { label: "Calendário de postagens", plans: [false, true, true] },
      { label: "Relatório mensal de resultados", plans: [false, true, true] },
      { label: "Fotos e vídeos profissionais no local", plans: [false, false, true] },
      { label: "Campanhas e criativos focados em vendas", plans: [false, false, true] },
      { label: "Acompanhamento prioritário", plans: [false, false, true] },
    ],
  },
};

export const pricing = {
  title: "Modelo comercial",
  intro:
    "Transparente desde o primeiro contato: um valor para implantar e um valor mensal para manter e crescer.",
  groups: [
    {
      title: "Desenvolvimento inicial",
      items: ["Site ou aplicação sob medida (pagamento único)"],
    },
    {
      title: "Planos mensais",
      items: ["Essencial", "Negócio + Redes", "Digital Profissional"],
    },
    {
      title: "Serviços extras (orçados à parte)",
      items: [
        "Verba de anúncios, paga direto à plataforma",
        "Integrações com outros sistemas",
        "Funcionalidades especiais",
      ],
    },
  ],
};

export const faq: {
  title: string;
  more: string;
  items: { q: string; a: string }[];
} = {
  title: "Perguntas frequentes",
  more: "Mais perguntas",
  items: [
    {
      q: "Quanto tempo leva para meu site ficar pronto?",
      a: "Depende do tamanho do projeto. O prazo vai por escrito na proposta, antes de você aprovar.",
    },
    {
      q: "Eu consigo editar meus produtos e preços?",
      a: "Sim. Os planos incluem um painel simples para você editar preços e itens do seu site ou catálogo.",
    },
    {
      q: "A hospedagem e o domínio estão incluídos?",
      a: "A hospedagem está incluída em todos os planos. O domínio (o endereço, como seunegocio.com.br) é contratado à parte.",
    },
    {
      q: "Existe taxa por venda ou outro custo?",
      a: "A Aruá não cobra comissão sobre as suas vendas: você paga a implantação, uma vez, e a mensalidade do plano. Ficam à parte o domínio, a verba de anúncios e integrações especiais. Se você cobrar por maquininha ou link de pagamento, as taxas são as do seu banco ou provedor.",
    },
    {
      q: "Como funciona o suporte?",
      a: "Pelo WhatsApp, direto com quem desenvolveu a sua solução.",
    },
    {
      q: "Posso mudar de plano depois?",
      a: "Pode. Você muda de plano quando o momento do seu negócio pedir.",
    },
    {
      q: "Emite nota fiscal ou substitui meu caixa?",
      a: "Não. As soluções cuidam da divulgação e do pedido. Seu sistema fiscal continua o mesmo.",
    },
    {
      q: "Recebe pagamento pelo site?",
      a: "Hoje não. O pagamento é combinado direto entre você e seu cliente.",
    },
    {
      q: "O Tlim já está disponível?",
      a: "Ainda não. O que está no site é uma demonstração, com restaurante fictício e dados simulados.",
    },
    {
      q: "O que a implantação inclui?",
      a: "A implantação, paga uma vez, coloca o seu site ou catálogo no ar. Sistemas sob medida são orçados à parte.",
    },
    {
      q: "A verba dos anúncios está incluída?",
      a: "Não. A Aruá cuida das campanhas; o valor investido nos anúncios é pago direto à plataforma, como Meta ou Google.",
    },
    {
      q: "Meus dados e os dos meus clientes ficam seguros?",
      a: "O site usa conexão segura (HTTPS). A proposta informa onde os dados ficam, quem tem acesso e como são feitas as cópias, de acordo com a LGPD.",
    },
    {
      q: "Posso ver um sistema da Aruá funcionando antes de contratar?",
      a: "Pode. Nos produtos e no portfólio há demonstrações que você abre no celular, no tablet ou no computador.",
    },
  ],
};

// Aplicações personalizadas (sistemas sob medida).
export const customApps = {
  title: "Aplicações personalizadas",
  intro: "Sistemas feitos para o jeito que o seu negócio funciona, e não o contrário.",
  examplesTitle: "Exemplos de uso",
  examples: [
    {
      icon: "utensils",
      title: "Restaurantes e lanchonetes",
      description: "Cardápio digital, pedidos organizados e envio direto para o WhatsApp.",
    },
    {
      icon: "store",
      title: "Lojas",
      description: "Catálogo de produtos, pedidos e acompanhamento de vendas.",
    },
    {
      icon: "bed",
      title: "Hospedagens",
      description: "Vitrine com fotos, modalidades e pedidos de reserva completos.",
    },
    {
      icon: "calendar",
      title: "Prestadores de serviço",
      description: "Agendamentos, lembretes e organização de clientes.",
    },
  ],
  featuresTitle: "Funcionalidades",
  features: [
    "Pedidos e reservas pelo site",
    "Agendamentos",
    "Catálogo e cardápio digital",
    "Integração com WhatsApp",
    "Painel para você editar tudo sem mexer em código",
    "Relatórios de acesso e de vendas",
  ],
  salesTitle: "Processo de venda",
  sales: [
    {
      title: "Conversa",
      description: "Entendemos como você trabalha hoje e o que precisa resolver.",
    },
    { title: "Demonstração", description: "Você vê um sistema parecido funcionando ao vivo." },
    { title: "Proposta", description: "Escopo, prazo e valor por escrito, sem surpresa." },
    { title: "Aprovação", description: "Com a proposta aprovada, começamos a implantação." },
  ],
  cta: "Quero um sistema sob medida",
};

// Processo de implantação (antes "Como trabalhamos").
export const process: { title: string; intro: string; deadline: string; steps: Item[] } = {
  title: "Processo de implantação",
  intro: "Um caminho simples e transparente, da proposta aprovada ao sistema no ar.",
  deadline: "O prazo de cada projeto vai por escrito na proposta.",
  steps: [
    {
      title: "Aprovação da proposta",
      description: "Escopo, etapas e prazo definidos por escrito.",
    },
    { title: "Desenvolvimento", description: "Construímos a solução com acompanhamento próximo." },
    {
      title: "Configurações e testes",
      description: "Tudo conferido antes de chegar ao seu cliente.",
    },
    { title: "Treinamento", description: "Você aprende a usar e a editar o que precisar." },
    { title: "Publicação", description: "No ar, com hospedagem, segurança e monitoramento." },
  ],
};

export const technical = {
  title: "Estrutura técnica",
  intro: "Tecnologia atual, segura e preparada para crescer junto com o seu negócio.",
  items: [
    { icon: "code", title: "Tecnologias", description: "React, TypeScript e Node.js." },
    {
      icon: "database",
      title: "Banco de dados",
      description: "SQLite ou PostgreSQL, conforme o tamanho do sistema.",
    },
    {
      icon: "shield",
      title: "Segurança",
      description: "Conexão segura (HTTPS), acesso restrito e cuidado com dados conforme a LGPD.",
    },
    {
      icon: "server",
      title: "Hospedagem",
      description: "Em nuvem, escolhida conforme o tamanho de cada projeto.",
    },
    {
      icon: "trending",
      title: "Escalabilidade",
      description: "Estrutura que cresce sem precisar refazer tudo.",
    },
  ],
};

export const management = {
  title: "Gestão e resultados",
  intro: "Você acompanha o que o digital está trazendo para o seu negócio.",
  items: [
    "Relatórios de acesso",
    "Relatórios de vendas",
    "Métricas de social media",
    "Acompanhamento de performance",
  ],
};

export const evolution = {
  title: "Manutenção e evolução",
  intro: "Depois de publicado, seguimos juntos para manter e melhorar.",
  items: [
    "Atualizações contínuas",
    "Correções de bugs",
    "Suporte técnico",
    "Novas funcionalidades",
    "Reuniões estratégicas trimestrais",
  ],
};

export const portfolio = {
  title: "Portfólio",
  intro:
    "Projetos da Aruá e trabalhos para clientes. Os que estão hospedados conosco você pode abrir e usar ao vivo.",
  all: "Todos",
  categories: {
    site: "Sites",
    aplicacao: "Aplicações",
    sistema: "Sistemas",
    social: "Social media",
    audiovisual: "Produção audiovisual",
  },
  kinds: { product: "Produto Aruá", case: "Case de cliente" },
  empty: "Nenhum projeto nesta categoria ainda.",
  testimonialsTitle: "Resultados e depoimentos",
  testimonialsEmpty: "",
};

// Situação dos sistemas, calculada pela verificação automática (npm run status).
export const liveStates = {
  planned: "Em preparação",
  maintenance: "Em manutenção",
  unchecked: "Aguardando verificação",
  online: "No ar",
  offline: "Fora do ar",
};

export const environments = {
  production: "Produção",
  demo: "Demonstração",
  staging: "Homologação",
};

export const status = {
  title: "Status dos sistemas",
  intro: "Situação dos sistemas hospedados pela Aruá, verificada automaticamente.",
  empty: "Nenhum sistema publicado ainda.",
  lastCheck: "Última verificação",
  uptime: "Disponibilidade em 30 dias",
  never: "ainda não verificado",
  open: "Abrir",
};

export const support = {
  title: "Suporte",
  intro: "Ajuda rápida para quem já é cliente e para quem quer conhecer.",
  helpTitle: "Central de ajuda",
  tutorialsTitle: "Tutoriais e manuais",
  // A DEFINIR: acrescente tutoriais quando existirem, como { title, url }. Vazio, a seção não aparece.
  tutorials: [] as { title: string; url: string }[],
  directTitle: "Contato direto",
  statusTitle: "Status do sistema",
  statusText: "Veja se os sistemas hospedados pela Aruá estão funcionando agora.",
  statusCta: "Ver status",
  requestTitle: "Solicitar suporte",
  requestText:
    "Descreva o problema, em qual sistema ele acontece e, se puder, o que você estava fazendo.",
};

export const testimonials = {
  title: "Quem já vende melhor com a Aruá",
  intro: "O que dizem os clientes.",
};

// MODELOS de depoimento, para ver o layout e combinar o texto com cada cliente.
// NÃO são depoimentos reais: no site público só aparecem os que tiverem confirmed: true, e isso só deve
// ser marcado depois de o cliente confirmar o texto e o nome e autorizar por escrito (ver AGENTS.md).
// Depoimentos reais autorizados, cadastrados na Área restrita, têm prioridade e aparecem no lugar destes.
export const testimonialTemplates: {
  id: string;
  quote: string;
  author: string;
  role: string;
  confirmed: boolean;
}[] = [
  {
    id: "modelo-comercio",
    quote:
      "Meus clientes passaram a escolher as peças no catálogo e o pedido chega pronto no WhatsApp. Acabou a conversa de “qual o preço?”.",
    author: "[Nome do cliente]",
    role: "[Nome da loja] · loja de roupas",
    confirmed: false,
  },
  {
    id: "modelo-restaurante",
    quote:
      "O cardápio online organizou os pedidos aqui no restaurante, e quando preciso de alguma coisa falo direto com quem mexeu no sistema.",
    author: "[Nome do cliente]",
    role: "[Nome do restaurante] · restaurante",
    confirmed: false,
  },
  {
    id: "modelo-hospedagem",
    quote:
      "As solicitações de reserva chegam com datas, número de hóspedes e acomodação. Ficou muito mais fácil responder.",
    author: "[Nome do cliente]",
    role: "[Nome da pousada] · hospedagem",
    confirmed: false,
  },
];

export const contact = {
  title: "Vamos conversar sobre o seu negócio?",
  intro: "Conte como você vende hoje. A conversa é pelo WhatsApp, direto com quem desenvolve.",
  closingCta: "Falar no WhatsApp agora",
  whatsappCta: "Enviar pelo WhatsApp",
  whatsappNote:
    "O site não guarda esses dados: eles vão na mensagem que você envia pelo WhatsApp. Veja a",
  // Aparece só quando o site pode guardar contatos (ver src/lib/contact-store.ts).
  save: {
    phoneLabel: "Seu WhatsApp, com DDD (para guardar o contato)",
    consent:
      "Autorizo a Aruá a guardar meu nome, WhatsApp e mensagem para retornar este contato. Veja a",
    optional: "É opcional: sem marcar, a conversa no WhatsApp funciona do mesmo jeito.",
    nameError: "Informe seu nome para guardar o contato, ou desmarque a autorização.",
    phoneError: "Informe o WhatsApp com DDD, ou desmarque a autorização.",
  },
  success: "Mensagem enviada. Obrigado pelo contato!",
  topicLabel: "Assunto",
  topics: {
    orcamento: "Solicitar orçamento",
    teste: "Testar um produto da Aruá",
    reuniao: "Agendar uma reunião",
    suporte: "Suporte técnico",
    outro: "Outro assunto",
  },
  infoTitle: "Informações",
};

// Área do cliente: o acesso é em /painel. O que ainda não funciona fica com `soon: true` (selo "Em breve").
export const clientArea = {
  title: "Área do cliente",
  intro:
    "Um espaço só seu para falar com a Aruá e acompanhar os seus sites, no celular ou no computador.",
  signInTitle: "Já é cliente?",
  signInText: "Entre com o seu acesso ou peça um para a Aruá aprovar.",
  signInCta: "Entrar",
  signInHref: "/painel",
  requestCta: "Pedir acesso",
  requestHref: "/cadastro",
  featuresTitle: "O que você encontra",
  features: [
    {
      icon: "support",
      title: "Chamados de suporte",
      text: "Abra um chamado, acompanhe a situação e converse com a Aruá, com tudo registrado no mesmo lugar.",
      soon: false,
    },
    {
      icon: "track",
      title: "Seus sites",
      text: "Veja se os sites que a Aruá cuida para você estão no ar, com a hora da última verificação.",
      soon: false,
    },
    {
      icon: "approve",
      title: "Aprovar materiais",
      text: "Aprove posts e peças antes de irem ao ar, ou peça ajustes com um comentário.",
      soon: true,
    },
    {
      icon: "reports",
      title: "Relatórios",
      text: "O relatório mensal com o que foi feito e os indicadores do seu negócio, cada número com fonte e data.",
      soon: true,
    },
  ],
  accessTitle: "Acesso pessoal e seguro",
  accessText:
    "Cada acesso é aprovado pela Aruá antes de existir. Não há cadastro aberto, e cada um vê só o que é seu.",
  previewTitle: "Quer ver o que vem depois?",
  previewText:
    "A área do gestor do Tlim dá uma ideia das próximas etapas: pedidos, clientes, aprovações e pesquisas, com um restaurante de exemplo.",
  previewCta: "Ver a demonstração",
  previewHref: "/demonstracoes/tlim/visao-geral",
  contactCta: "Falar com a Aruá",
};
