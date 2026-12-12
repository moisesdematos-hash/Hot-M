import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Política de Garantia e Reembolso | HOT-M Angola',
  description:
    'Regras oficiais de garantia incondicional de 7 a 30 dias, estorno bancário via IBAN/Multicaixa e mediação de disputas na HOT-M.',
};

export default function RefundPolicyPage() {
  const companyName =
    process.env.NEXT_PUBLIC_COMPANY_LEGAL_NAME || 'HOT-M Comércio Digital & Tecnologia, Lda.';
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
            <Link href="/terms" className="text-slate-500 hover:text-orange-600 transition">
              Termos
            </Link>
            <Link href="/privacy" className="text-slate-500 hover:text-orange-600 transition">
              Privacidade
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
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400">
              Protecção ao Consumidor — Garantia Oficial de 7 a 30 Dias
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mt-3 text-slate-900 dark:text-white tracking-tight">
              Política de Garantia, Reembolso e Disputas
            </h1>
            <p className="text-xs text-slate-500 mt-2">
              Segurança total para compradores e produtores nas transações processadas via Multicaixa Express, Referência ProxyPay/EMIS, PayPay África e PayPal.
            </p>
          </div>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              1. Garantia Incondicional Mínima de 7 Dias
            </h2>
            <p>
              Todos os infoprodutos comercializados na HOT-M contam com um prazo mínimo obrigatório de <strong>7 (sete) dias corridos de garantia incondicional</strong> a partir da confirmação do pagamento, podendo o produtor estender voluntariamente para 14 ou 30 dias na página de oferta.
            </p>
            <p>
              Dentro deste prazo, o comprador pode solicitar a devolução integral do valor pago caso o conteúdo não corresponda às suas expectativas ou à descrição da oferta.
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              2. Como Solicitar o Reembolso
            </h2>
            <ol className="list-decimal pl-5 space-y-2">
              <li>
                <strong>Pela Biblioteca do Comprador:</strong> Aceda à sua{' '}
                <Link href="/library" className="text-orange-600 font-semibold underline">
                  Biblioteca de Produtos
                </Link>
                , selecione o pedido adquirido e acione a opção <em>&ldquo;Solicitar Reembolso&rdquo;</em>;
              </li>
              <li>
                <strong>Pela Central de Suporte:</strong> Abra um chamado formal em{' '}
                <Link href="/dashboard/support" className="text-orange-600 font-semibold underline">
                  Central de Suporte HOT-M
                </Link>{' '}
                indicando o código do pedido ou comprovativo Multicaixa/PayPay/PayPal;
              </li>
              <li>
                <strong>Pelo Canal Oficial:</strong> Envie solicitação direta para <strong>{supportEmail}</strong> ou através do botão de WhatsApp Oficial exibido no checkout.
              </li>
            </ol>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              3. Prazo e Forma de Devolução por Método de Pagamento
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Pagamentos via Multicaixa Express, Referência Bancária (EMIS/ProxyPay) ou PayPay África:</strong> O valor integral em Kwanzas (AOA) é restituído por transferência bancária direta para o IBAN angolano (<code>AO06</code>) indicado pelo comprador em até <strong>3 a 5 dias úteis</strong> após aprovação;
              </li>
              <li>
                <strong>Pagamentos Internacionais via PayPal:</strong> O estorno é creditado diretamente na conta PayPal ou cartão de origem da transação;
              </li>
              <li>
                <strong>Revogação Automática &amp; Ledger:</strong> No ato da aprovação do reembolso, o direito de acesso ao produto é encerrado automaticamente (<code>INV-007</code>) e os saldos retidos do produtor/afiliado são estornados de forma auditável no livro-razão.
              </li>
            </ul>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              4. Prevenção de Abuso e Mediação Imparcial
            </h2>
            <p>
              Pedidos submetidos após o término do período de garantia ou com evidência comprovada de fraude, redistribuição ilegal/pirataria do material descarregado serão analisados pela equipa de Compliance da HOT-M, que atua como mediadora imparcial entre Comprador e Produtor segundo a legislação da República de Angola.
            </p>
          </section>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 justify-between items-center text-xs text-slate-500">
            <div className="flex flex-wrap gap-4">
              <Link href="/terms" className="hover:text-orange-600 font-semibold underline">
                Termos de Uso
              </Link>
              <Link href="/privacy" className="hover:text-orange-600 font-semibold underline">
                Política de Privacidade
              </Link>
            </div>
            <Link href="/dashboard/support" className="text-orange-600 font-bold hover:underline">
              Falar com o Suporte HOT-M →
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
