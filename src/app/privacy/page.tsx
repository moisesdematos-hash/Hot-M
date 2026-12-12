import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Política de Privacidade & Protecção de Dados | HOT-M Angola',
  description:
    'Política de Privacidade, Segurança Bancária e Protecção de Dados Pessoais (Lei n.º 22/11) da Plataforma HOT-M em Angola.',
};

export default function PrivacyPage() {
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
            <Link href="/terms" className="text-slate-500 hover:text-orange-600 transition">
              Termos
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
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
              Protecção de Dados — Lei n.º 22/11 (APD Angola)
            </span>
            <h1 className="text-3xl sm:text-4xl font-black mt-3 text-slate-900 dark:text-white tracking-tight">
              Política de Privacidade e Dados Pessoais
            </h1>
            <p className="text-xs text-slate-500 mt-2">
              Em conformidade com a Lei da Protecção de Dados Pessoais da República de Angola (Lei n.º 22/11) e diretrizes da Agência de Protecção de Dados (APD).
            </p>
          </div>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              1. Compromisso de Confidencialidade e Segurança
            </h2>
            <p>
              A <strong>HOT-M</strong> ({companyName}) protege a confidencialidade, integridade e disponibilidade dos dados pessoais de Compradores, Produtores e Afiliados. Recolhemos apenas os dados estritamente necessários para processar transações financeiras seguras, libertar produtos digitais, cumprir obrigações fiscais e prevenir fraudes.
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              2. Categorias de Dados Recolhidos
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Dados do Comprador:</strong> Nome completo, e-mail (para entrega imediata do acesso e fatura/recibo) e número de telemóvel quando utilizado para notificações de pagamento Multicaixa Express ou PayPay África. A HOT-M <strong>jamais armazena PINs bancários ou códigos secretos Multicaixa</strong>.
              </li>
              <li>
                <strong>Dados KYC de Produtores e Afiliados:</strong> Nome legal completo, número do Bilhete de Identidade (BI) ou Passaporte, NIF (Número de Identificação Fiscal) e coordenadas bancárias angolanas (IBAN <code>AO06</code> de titularidade própria) exigidos para liquidação segura de comissões e prevenção ao branqueamento de capitais (Lei n.º 5/20).
              </li>
              <li>
                <strong>Registos Técnicos e Anti-Fraude:</strong> Endereço IP, carimbo temporal (timestamp), cabeçalhos de sessão autenticada (JWT/Cookies HttpOnly) e logs imutáveis de auditoria financeira.
              </li>
            </ul>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              3. Partilha Restrita com Operadores Financeiros Autorizados
            </h2>
            <p>
              <strong>A HOT-M nunca vende nem comercializa dados pessoais a terceiros.</strong> A transmissão criptografada (TLS/HTTPS) ocorre exclusivamente com os parceiros indispensáveis à execução da compra:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>EMIS / ProxyPay &amp; PayPay África:</strong> Processamento de pagamentos por Multicaixa Express, Referência ATM/Internet Banking e carteira digital;
              </li>
              <li>
                <strong>PayPal:</strong> Processamento de pagamentos internacionais;
              </li>
              <li>
                <strong>Infraestrutura de E-mail Transacional &amp; Base de Dados Isolada (RLS):</strong> Entrega de credenciais de acesso e guarda segura com políticas de isolamento por linha (<em>Row-Level Security</em>).
              </li>
            </ul>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              4. Direitos do Titular e Retenção Legal
            </h2>
            <p>
              Nos termos da Lei n.º 22/11, o titular pode consultar, atualizar ou solicitar a eliminação dos seus dados pessoais através do seu Painel de Perfil ou pelo canal oficial de suporte, respeitados os prazos obrigatórios de conservação de registos contabilísticos e bancários determinados pelo Banco Nacional de Angola (BNA) e pela Administração Geral Tributária (AGT).
            </p>
          </section>

          <section className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              5. Encarregado de Protecção de Dados &amp; Contacto Oficial
            </h2>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-1 text-xs">
              <p>
                <strong>Responsável pelo Tratamento:</strong> {companyName}
              </p>
              <p>
                <strong>NIF:</strong> {companyNif}
              </p>
              <p>
                <strong>Canal de Privacidade &amp; Apoio:</strong> {supportEmail}
              </p>
            </div>
          </section>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 justify-between items-center text-xs text-slate-500">
            <div className="flex flex-wrap gap-4">
              <Link href="/terms" className="hover:text-orange-600 font-semibold underline">
                Termos de Uso
              </Link>
              <Link href="/refund-policy" className="hover:text-orange-600 font-semibold underline">
                Política de Reembolso (7 Dias)
              </Link>
            </div>
            <Link href="/dashboard/support" className="text-orange-600 font-bold hover:underline">
              Canal de Privacidade e Apoio →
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
