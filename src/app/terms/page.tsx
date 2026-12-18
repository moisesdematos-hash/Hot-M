import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Termos de Serviço & Conformidade Bancária | HOT-M Angola',
  description:
    'Termos Gerais de Utilização, Pagamentos Multicaixa EMIS/ProxyPay e Conformidade KYC/BCFT da Plataforma HOT-M em Angola.',
};

export default function TermsPage() {
  const companyName =
    process.env.NEXT_PUBLIC_COMPANY_LEGAL_NAME || 'HOT-M Comércio Digital & Tecnologia, Lda.';
  const companyNif =
    process.env.NEXT_PUBLIC_COMPANY_NIF || 'Em conformidade fiscal AGT — Luanda, Angola';
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'suporte@hot-m.ao';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-orange-500 selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black text-xl shadow-md shadow-orange-500/20 group-hover:scale-105 transition">
              H
            </div>
            <span className="font-extrabold text-2xl tracking-tight bg-gradient-to-r from-orange-600 via-amber-600 to-slate-900 dark:to-white bg-clip-text text-transparent">
              HOT-M
            </span>
          </Link>
          <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
            <Link href="/privacy" className="text-slate-500 hover:text-orange-600 transition">
              Privacidade
            </Link>
            <Link href="/refund-policy" className="text-slate-500 hover:text-orange-600 transition">
              Reembolso
            </Link>
            <Link href="/marketplace" className="text-orange-600 hover:underline">
              ← Marketplace
            </Link>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-12 shadow-sm space-y-8">
          <div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 dark:bg-orange-950 text-orange-600 dark:text-orange-400">
              Marco Legal &amp; Compliance Bancário — República de Angola
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mt-3 text-slate-900 dark:text-white tracking-tight">
              Termos Gerais de Uso e Serviço
            </h1>
            <p className="text-xs text-slate-500 mt-2">
              Em conformidade com a Lei n.º 2/14 (Comércio Electrónico), Lei n.º 15/14 (Direitos de Autor), Lei n.º 22/11 (Protecção de Dados) e Lei n.º 5/20 (Prevenção e Combate ao Branqueamento de Capitais).
            </p>
            <nav aria-label="Índice das Políticas HOT-M" className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-bold">
              {[
                { href: '#hospedagem-externa', label: '6. YouTube & Drive' },
                { href: '#uso-ia', label: '7. Uso Justo de IA' },
                { href: '#afiliados', label: '8. Conduta de Afiliados' },
                { href: '#saas-licencas', label: '9. SaaS & Licenças' },
                { href: '#taxas-saques', label: '10. Taxas & Saques' },
                { href: '#publicidade-ads', label: '11. HOT-M Ads' },
                { href: '#avaliacoes-ranking', label: '12. Avaliações & Ranking' },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-orange-100 hover:text-orange-700 dark:hover:bg-orange-950 dark:hover:text-orange-300 transition"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              1. Objeto, Entidade Operadora e Natureza da Plataforma
            </h2>
            <p>
              A <strong>HOT-M</strong> (operada por <strong>{companyName}</strong>) é uma infraestrutura tecnológica de comércio eletrónico e distribuição de produtos digitais operada na República de Angola, que possibilita a Produtores (Criadores de Conteúdo) criar, publicar, comercializar e entregar infoprodutos (cursos online, videoaulas, e-books, templates, software SaaS e agentes digitais), e a Compradores adquirir e aceder a esses conteúdos de forma segura e auditável.
            </p>
            <p>
              A HOT-M atua como intermediadora tecnológica e sub-adquirente/facilitadora de checkout digital, processando a liquidação através de instituições de pagamento autorizadas e garantindo a entrega automatizada dos direitos de acesso (<em>Entitlements</em>) após confirmação bancária.
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              2. Cadastro, Verificação KYC e Prevenção à Fraude (Lei n.º 5/20)
            </h2>
            <p>
              O registo na plataforma exige dados verídicos, completos e atualizados. É expressamente proibida a criação de contas com identidades fictícias, uso não autorizado de documentos ou contas bancárias de terceiros, ou comercialização de produtos ilícitos/fraudulentos.
            </p>
            <p>
              Em cumprimento da <strong>Lei n.º 5/20 de Prevenção e Combate ao Branqueamento de Capitais e Financiamento do Terrorismo (BCFT)</strong> e das exigências de compliance da rede interbancária angolana, todos os Produtores e Afiliados devem concluir a <strong>Verificação de Identidade (KYC — Bilhete de Identidade/Passaporte e NIF)</strong> antes da autorização de qualquer saque bancário, devendo o IBAN angolano (<code>AO06</code>) pertencer obrigatoriamente ao titular verificado.
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              3. Gateways de Pagamento, Moeda e Segurança Transacional
            </h2>
            <p>
              As transações nacionais em Angola são cotadas e liquidadas em <strong>Kwanzas (AOA)</strong> através de canais oficiais certificados:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Multicaixa Express &amp; Referência Bancária (EMIS / ProxyPay):</strong> Processamento interbancário direto com validação criptográfica de webhooks e reconciliação em livro-razão de partidas dobradas (<em>Double-Entry Ledger</em>);
              </li>
              <li>
                <strong>PayPay África:</strong> Liquidação instantânea via carteira digital móvel em Angola;
              </li>
              <li>
                <strong>PayPal Internacional:</strong> Processamento em moeda estrangeira (USD/EUR) para compradores da diáspora e mercados internacionais (CPLP, Europa e Américas).
              </li>
            </ul>
            <p>
              O valor final apresentado no checkout é calculado exclusivamente no servidor da HOT-M (Invariante de Segurança <code>INV-001</code>), protegendo compradores e produtores contra adulteração de preços.
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              4. Direitos Autorais, Conteúdos Proibidos e Responsabilidade
            </h2>
            <p>
              É estritamente proibido publicar, vender ou distribuir na HOT-M conteúdos que violem a Lei n.º 15/14 (Direitos de Autor e Conexos), esquemas de pirâmide financeira, promessas enganosas de ganhos garantidos, pirataria, plágio ou material difamatório.
            </p>
            <p>
              A HOT-M reserva-se o direito de suspender preventivamente produtos, reter saldos cautelares para cobertura de reembolsos/chargebacks e banir contas que apresentem índices anormais de disputas ou violação contratual.
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              5. Garantia Legal Mínima de 7 Dias e Reembolsos
            </h2>
            <p>
              Todas as compras realizadas na HOT-M beneficiam de uma garantia incondicional mínima de <strong>7 (sete) dias corridos</strong> a contar da confirmação do pagamento (podendo ser ampliada para 14 ou 30 dias pelo produtor). As regras completas de devolução via IBAN ou estorno constam na nossa{' '}
              <Link href="/refund-policy" className="text-orange-600 font-semibold underline">
                Política de Garantia, Reembolso e Disputas
              </Link>
              .
            </p>
          </section>

          <section id="hospedagem-externa" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              6. Política de Hospedagem, Vídeos YouTube, Google Drive e Links Externos
            </h2>
            <p>
              Para garantir rapidez de acesso em Angola e na CPLP, custos sustentáveis e protecção contra pirataria, os Produtores comprometem-se a cumprir as seguintes regras de entrega de conteúdos:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Vídeos de Cursos (YouTube / Vimeo):</strong> Aulas em vídeo devem ser hospedadas preferencialmente no <strong>YouTube em modo «Não Listado» (Unlisted)</strong> ou no <strong>Vimeo Privado</strong> com permissão de incorporação. É estritamente proibido comercializar links de vídeos públicos gratuitos como conteúdo pago exclusivo.
              </li>
              <li>
                <strong>E-books, PDFs e Ficheiros (Cofre HOT-M vs. Google Drive / Dropbox):</strong> Ficheiros digitais leves até <strong>15 MB</strong> (ou até <strong>50 MB</strong> em planos PRO/Studio) podem ser guardados directamente no <strong>Cofre Privado HOT-M</strong> (links temporários anti-pirataria de 15 minutos). Ficheiros maiores ou pastas completas devem ser entregues via <strong>Google Drive, Dropbox ou Notion</strong> configurados obrigatoriamente como <em>«Qualquer pessoa com o link pode visualizar/transferir»</em> (nunca em modo restrito/privado).
              </li>
              <li>
                <strong>Disponibilidade &amp; Anti-Link Quebrado:</strong> O Produtor é responsável por manter todos os links externos (YouTube, Google Drive, SaaS ou aplicativos) activos durante todo o período de acesso prometido. Em caso de link quebrado, removido ou sem permissão, o Produtor tem <strong>24 horas</strong> para repor o acesso; não o fazendo, o produto poderá ser pausado preventivamente e o comprador terá direito a reembolso debitado do saldo do Produtor.
              </li>
              <li>
                <strong>Direitos Autorais sobre Links Externos:</strong> É proibida a venda ou redistribuição de links para cursos, e-books ou softwares de terceiros sem licença expressa do titular dos direitos (Lei n.º 15/14).
              </li>
            </ul>
          </section>

          <section id="uso-ia" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              7. Política de Uso Justo de Inteligência Artificial (Estúdio IA &amp; Super Agentes)
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Titularidade e Responsabilidade:</strong> O Produtor detém os direitos comerciais sobre os conteúdos que criar com o Estúdio IA, Whiteboard Studio e Super Agentes da HOT-M, assumindo integral responsabilidade legal pela revisão, veracidade e conformidade antes da publicação.
              </li>
              <li>
                <strong>Usos Proibidos:</strong> É estritamente proibido utilizar as ferramentas de IA para gerar spam em massa, clonagem de voz/imagem (deepfakes) sem consentimento expresso, desinformação financeira, fraude documental ou cópia literal de obras protegidas por direitos de autor.
              </li>
            </ul>
          </section>

          <section id="afiliados" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              8. Código de Conduta do Programa de Afiliados
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Proibição de Auto-Compra:</strong> É proibida a compra de produtos através do próprio link de afiliado (<code>/r/[codigo]</code>) com o objectivo de obter desconto ou comissão indevida, sujeita ao cancelamento automático da comissão.
              </li>
              <li>
                <strong>Publicidade Ética &amp; Anti-Spam:</strong> São proibidos o envio de spam não solicitado em grupos de WhatsApp/Telegram, promessas falsas de «lucro garantido» e anúncios pagos em motores de busca utilizando a marca registada do produtor sem autorização prévia (<em>Brand Bidding</em>).
              </li>
              <li>
                <strong>Comissões Progressivas:</strong> Os níveis de comissão (Bronze, Prata, Ouro) são atribuídos exclusivamente com base em vendas reais liquidadas e não reembolsadas.
              </li>
            </ul>
          </section>

          <section id="saas-licencas" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              9. Política de SaaS, Licenças (HOTM-XXXX) e Assinaturas Recorrentes
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Transparência da Oferta:</strong> Produtores de SaaS e Software devem informar claramente a duração da licença (vitalícia, mensal ou anual), o limite de dispositivos/domínios incluídos e o canal oficial de suporte (com prazo máximo recomendado de resposta de <strong>48 horas úteis</strong>).
              </li>
              <li>
                <strong>Cancelamento Sem Multas Ocultas:</strong> Compradores de assinaturas recorrentes têm direito a cancelar a renovação automática a qualquer momento na sua Biblioteca (<code>/library</code>), mantendo o acesso até ao fim do período já pago.
              </li>
              <li>
                <strong>Protecção Anti-Pirataria:</strong> As chaves <code>HOTM-XXXX-XXXX-XXXX</code> são pessoais e intransmissíveis. Em caso de reembolso aprovado, a licença é revogada automaticamente.
              </li>
            </ul>
          </section>

          <section id="taxas-saques" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              10. Política Transparente de Taxas, Retenção (7 Dias) e Saques
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Retenção Cautelar de 7 Dias:</strong> Para cobrir a garantia legal do consumidor, os créditos de vendas permanecem em retenção durante <strong>7 (sete) dias corridos</strong> após a confirmação do pagamento, ficando automaticamente disponíveis para saque após esse prazo.
              </li>
              <li>
                <strong>Modalidades de Saque:</strong> Os Produtores e Afiliados com KYC aprovado e IBAN angolano (<code>AO06</code>) em nome próprio podem escolher entre <strong>Saque Padrão</strong> ou <strong>Saque Express 24h</strong> (sujeito à taxa express transparente apresentada antes da confirmação).
              </li>
              <li>
                <strong>Compensação de Reembolsos:</strong> Em caso de reembolso aprovado após o produtor já ter levantado o saldo, o valor correspondente é registado como saldo devedor no Ledger contabilístico e compensado automaticamente nas vendas futuras.
              </li>
            </ul>
          </section>

          <section id="publicidade-ads" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              11. Política de Publicidade (HOT-M Ads &amp; Impulsionamento)
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Anúncios Proibidos:</strong> É estritamente proibida a veiculação nos espaços patrocinados (Hotplace, Biblioteca e Painel) de esquemas de pirâmide financeira, casas de apostas não licenciadas em Angola, promessas médicas/terapêuticas milagrosas, conteúdo adulto, armas ou publicidade enganosa.
              </li>
              <li>
                <strong>Moderação &amp; Pausa Preventiva:</strong> A HOT-M reserva-se o direito de recusar ou pausar imediatamente qualquer campanha que viole estas regras ou gere denúncias fundadas dos utilizadores.
              </li>
            </ul>
          </section>

          <section id="avaliacoes-ranking" className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300 scroll-mt-24">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              12. Política de Avaliações Verificadas e Integridade do Ranking Hotplace
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Apenas Compradores Reais:</strong> Somente utilizadores com compra confirmada podem publicar avaliações e notas (1 a 5 estrelas) nos produtos do Hotplace.
              </li>
              <li>
                <strong>Anti-Manipulação de Temperatura:</strong> É proibida a simulação de compras, troca combinada de avaliações falsas ou uso de bots para inflacionar artificialmente a temperatura (<code>°</code>) e a posição no ranking, sujeita à suspensão do produto e desqualificação da conta.
              </li>
            </ul>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              13. Identificação Corporativa, Foro e Contactos Oficiais
            </h2>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-1 text-xs">
              <p>
                <strong>Entidade Operadora:</strong> {companyName}
              </p>
              <p>
                <strong>Identificação Fiscal (NIF):</strong> {companyNif}
              </p>
              <p>
                <strong>Sede &amp; Foro Competente:</strong> Comarca de Luanda, República de Angola
              </p>
              <p>
                <strong>Canal Oficial de Suporte &amp; Compliance:</strong> {supportEmail}
              </p>
            </div>
          </section>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 justify-between items-center text-xs text-slate-500">
            <div className="flex flex-wrap gap-4">
              <Link href="/privacy" className="hover:text-orange-600 font-semibold underline">
                Política de Privacidade
              </Link>
              <Link href="/refund-policy" className="hover:text-orange-600 font-semibold underline">
                Política de Reembolso (7 Dias)
              </Link>
            </div>
            <Link href="/dashboard/support" className="text-orange-600 font-bold hover:underline">
              Abrir Ticket na Central de Ajuda →
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-8 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 text-center">
          © {new Date().getFullYear()} {companyName} • Luanda, Angola. Todos os direitos reservados.
        </div>
      </footer>
    </div>
  );
}
