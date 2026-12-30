import { createFileRoute } from "@tanstack/react-router";
import { PORTAL_ENABLED } from "@/lib/portal/api";
import { aruaWhatsapp, whatsappLinkProps } from "@/lib/arua-whatsapp";
import { IS_PUBLIC_SITE } from "@/lib/demo-mode";
import { CONTACT_STORAGE_ENABLED } from "@/lib/contact-store";
import { SiteHeader, SiteFooter } from "@/components/site/SiteHeader";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade — Aruá" },
      {
        name: "description",
        content: "Como a Aruá trata os dados enviados pelo site, de acordo com a LGPD.",
      },
      { property: "og:title", content: "Política de Privacidade — Aruá" },
      {
        property: "og:description",
        content: "Como a Aruá trata os dados enviados pelo site (LGPD).",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto max-w-3xl space-y-5 px-4 py-16 text-muted-foreground">
        <h1 className="text-3xl font-bold text-primary">Política de Privacidade</h1>
        <p>
          Esta página explica, de forma simples, como tratamos os dados enviados por este site,
          seguindo a Lei Geral de Proteção de Dados (LGPD).
        </p>
        {IS_PUBLIC_SITE ? (
          <PublicSiteSections />
        ) : (
          <>
            <h2 className="text-xl font-semibold text-primary">Formulário de contato</h2>
            <p>
              Guardamos nome, e-mail, telefone (se informado) e a mensagem, apenas para responder ao
              seu contato. Não vendemos nem compartilhamos esses dados.
            </p>
            <h2 className="text-xl font-semibold text-primary">Pedidos de reserva</h2>
            <p>
              Nas páginas de hospedagem, guardamos nome, telefone, e-mail (se informado), datas,
              quantidade de pessoas e observações, para o estabelecimento responder ao seu pedido.
              Ao enviar pelo WhatsApp, a mensagem também passa a seguir as regras daquele serviço. O
              pedido não confirma a reserva: quem confirma é o estabelecimento.
            </p>
            <h2 className="text-xl font-semibold text-primary">Medição de visitas</h2>
            <p>
              Contamos visitas e cliques de forma anônima: sem cookies, sem endereço IP e sem
              identificar você. Registramos apenas a página, o botão clicado e se o acesso foi por
              celular ou computador. Se o seu navegador pede "não rastrear", nada é registrado.
            </p>
            <h2 className="text-xl font-semibold text-primary">Seus direitos</h2>
            <p>
              Você pode pedir acesso, correção ou exclusão dos seus dados respondendo ao e-mail que
              receber da Aruá. (A DEFINIR: e-mail oficial de contato para privacidade.)
            </p>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

const heading = "text-xl font-semibold text-primary";

// Site do domínio: estático, sem formulário que grave dados, sem cookies e sem medição própria.
function PublicSiteSections() {
  return (
    <>
      <h2 className={heading}>Contato</h2>
      {CONTACT_STORAGE_ENABLED ? (
        <>
          <p>
            Nome e mensagem vão no texto que você mesmo envia pelo WhatsApp, e a conversa passa a
            seguir as regras daquele serviço. O site só guarda dados se você marcar a autorização no
            formulário: assunto, nome, número de WhatsApp, mensagem e a data do envio.
          </p>
          <p>
            Usamos esses dados apenas para retornar o seu contato e acompanhar o pedido, com base no
            seu consentimento. Não vendemos esses dados. Eles ficam no banco de dados do serviço
            Supabase, em servidores nos Estados Unidos, com acesso restrito à Aruá. Guardamos
            enquanto o atendimento estiver em andamento ou até você pedir a exclusão. Você pode
            retirar o consentimento quando quiser.
          </p>
        </>
      ) : (
        <p>
          Este site não guarda o que você digita. Nome e mensagem vão no texto que você mesmo envia
          pelo WhatsApp, e a conversa passa a seguir as regras daquele serviço. Usamos o que você
          enviar para responder ao seu contato. Não vendemos esses dados.
        </p>
      )}
      {CONTACT_STORAGE_ENABLED && (
        <>
          <h2 className={heading}>Comentários</h2>
          <p>
            Se você deixar um comentário, guardamos seu nome, o nome da sua empresa (se informar) e
            o texto, com a data do envio. Eles só aparecem no site depois que você autoriza a
            publicação ao enviar e a Aruá aprova. Ficam no banco de dados do serviço Supabase, em
            servidores nos Estados Unidos. Para pedir a remoção do seu comentário, fale com a Aruá
            pelo WhatsApp.
          </p>
        </>
      )}
      {PORTAL_ENABLED && (
        <>
          <h2 className={heading}>Área do cliente</h2>
          <p>
            Vale para quem é cliente da Aruá e tem acesso liberado. Guardamos os dados do cadastro
            (nome, pessoa de contato, e-mail, telefone e plano), a conta de acesso, os endereços dos
            sites que cuidamos para você, os chamados e as mensagens trocadas neles, com data e
            autor. Usamos esses dados para prestar o serviço e o suporte contratados. Quando você
            abre ou responde um chamado, a Aruá recebe um aviso por e-mail com o nome do cliente e o
            assunto.
          </p>
          <p className="mt-3">
            Quando o acesso com Google ou Facebook estiver disponível e você escolher usá-lo,
            recebemos dessa rede o seu nome, e-mail, foto de perfil e um identificador da conta,
            apenas para confirmar quem você é. Não recebemos a sua senha nem publicamos nada em seu
            nome. A rede escolhida fica sabendo que você entrou na Área do cliente.
          </p>
          <p className="mt-3">
            Só a Aruá e as contas ligadas ao seu cadastro veem os seus chamados. Os dados ficam no
            serviço Supabase, em servidores nos Estados Unidos, enquanto o contrato durar. Depois do
            fim do contrato, o acesso é encerrado e apagamos esses dados em até 60 dias, ou antes,
            se você pedir, salvo o que a lei obrigar a guardar. Para manter a sessão aberta, o seu
            navegador guarda um código de acesso, apagado quando você sai.
          </p>
        </>
      )}
      {CONTACT_STORAGE_ENABLED && (
        <>
          <h2 className={heading}>Pedido de acesso</h2>
          <p>
            Para pedir acesso à Área do cliente, você informa nome, empresa, e-mail e telefone.
            Usamos esses dados para conferir quem está pedindo, liberar ou recusar o acesso e enviar
            o convite para o seu e-mail. A Aruá recebe um aviso por e-mail com o seu nome e o da
            empresa. O pedido é apagado em até 60 dias; se for aprovado, os dados passam para o seu
            cadastro de cliente. A senha que você cria vai direto para o serviço de login, por
            conexão protegida: ninguém da Aruá a vê.
          </p>
          <h2 className={heading}>Proteção dos formulários</h2>
          <p>
            Quando você autoriza um envio, carregamos o Turnstile, da Cloudflare, que analisa dados
            técnicos do navegador e o endereço IP para separar pessoas de robôs. Para limitar envios
            repetidos, guardamos por cerca de um dia um código calculado a partir do seu IP. O IP em
            si não é gravado por nós.
          </p>
        </>
      )}
      <h2 className={heading}>Visitas</h2>
      <p>
        O site não usa cookies nem faz medição própria de visitas. A hospedagem (Cloudflare) trata
        dados técnicos de acesso, como o endereço IP, para entregar e proteger as páginas. As fontes
        do texto são carregadas do Google Fonts.
      </p>
      <h2 className={heading}>Demonstrações</h2>
      <p>As demonstrações usam negócios fictícios e não salvam o que você preenche.</p>
      <h2 className={heading}>Seus direitos</h2>
      <p>
        Para pedir acesso, correção ou exclusão dos seus dados, fale com a Aruá pelo{" "}
        <a className="text-primary underline" href={aruaWhatsapp()} {...whatsappLinkProps}>
          WhatsApp
        </a>
        .
      </p>
    </>
  );
}
