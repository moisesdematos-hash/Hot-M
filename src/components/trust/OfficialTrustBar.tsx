'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface TrustConfigData {
  companyName: string;
  companyNif: string;
  companyLocation: string;
  supportEmail: string;
  supportWhatsapp: string;
  guaranteeDaysDefault: number;
}

interface OfficialTrustBarProps {
  productTitle?: string;
  guaranteeDays?: number;
  variant?: 'light' | 'dark' | 'adaptive';
}

const FALLBACK_TRUST: TrustConfigData = {
  companyName:
    process.env.NEXT_PUBLIC_COMPANY_LEGAL_NAME || 'HOT-M Comércio Digital & Tecnologia, Lda.',
  companyNif: process.env.NEXT_PUBLIC_COMPANY_NIF || 'Registado na AGT — Luanda, Angola',
  companyLocation: process.env.NEXT_PUBLIC_COMPANY_LOCATION || 'Luanda, República de Angola',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'suporte@hot-m.ao',
  supportWhatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '+244923000000',
  guaranteeDaysDefault: 7,
};

function buildWhatsAppUrl(phoneRaw: string, productTitle?: string): string {
  const digits = phoneRaw.replace(/\D/g, '');
  const cleanDigits = digits.startsWith('244') || digits.length > 9 ? digits : `244${digits}`;
  const text = productTitle
    ? `Olá! Estou no checkout da HOT-M e tenho uma dúvida sobre o produto "${productTitle}". Pode ajudar-me?`
    : 'Olá! Preciso de apoio oficial na plataforma HOT-M.';
  return `https://wa.me/${cleanDigits || '244923000000'}?text=${encodeURIComponent(text)}`;
}

export default function OfficialTrustBar({
  productTitle,
  guaranteeDays,
  variant = 'adaptive',
}: OfficialTrustBarProps) {
  const [trust, setTrust] = useState<TrustConfigData>(FALLBACK_TRUST);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/public/trust-config')
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.trust) {
          setTrust(data.trust);
        }
      })
      .catch(() => {
        // fallback already active
      });
    return () => {
      active = false;
    };
  }, []);

  const days = guaranteeDays || trust.guaranteeDaysDefault || 7;
  const waUrl = buildWhatsAppUrl(trust.supportWhatsapp, productTitle);

  const cardClasses =
    variant === 'dark'
      ? 'rounded-2xl border border-slate-800 bg-slate-900/90 text-slate-200 p-5 space-y-4'
      : 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-5 space-y-4 shadow-sm';

  return (
    <div className={cardClasses}>
      {/* Top Row: WhatsApp Support + 7-Day Guarantee */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-600 dark:text-emerald-400">
            <span>🛡️</span>
            <span>COMPRA PROTEGIDA • GARANTIA INCONDICIONAL DE {days} DIAS</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Pagamento auditado via Multicaixa Express, Referência Bancária (EMIS/ProxyPay), PayPay África e PayPal. Acesso libertado automaticamente após confirmação.
          </p>
        </div>

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition whitespace-nowrap"
        >
          <span>💬</span>
          <span>Dúvida? WhatsApp Oficial</span>
        </a>
      </div>

      {/* Bottom Row: Corporate Compliance & Legal Links (Required for EMIS/ProxyPay Audit) */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div>
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {trust.companyName}
          </span>{' '}
          &bull; NIF: {trust.companyNif} &bull; {trust.companyLocation}
        </div>
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <Link href="/terms" className="hover:text-orange-500 underline">
            Termos de Uso
          </Link>
          <Link href="/privacy" className="hover:text-orange-500 underline">
            Privacidade
          </Link>
          <Link href="/refund-policy" className="hover:text-orange-500 underline">
            Reembolso ({days}d)
          </Link>
        </div>
      </div>
    </div>
  );
}
