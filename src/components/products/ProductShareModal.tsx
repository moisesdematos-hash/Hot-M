'use client';

import React, { useState } from 'react';

interface ProductShareModalProps {
  title: string;
  slug: string;
  onClose: () => void;
}

export function ProductShareModal({ title, slug, onClose }: ProductShareModalProps) {
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://hot-m.vercel.app';
  const shareUrl = `${origin}/p/${slug}`;
  const whatsappText = encodeURIComponent(
    `🔥 Olha este produto na HOT-M: *${title}*\n\nAceda aqui com pagamento Multicaixa Express ou Referência:\n${shareUrl}`
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(
    shareUrl
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <div
      data-hotm-help-ui="true"
      role="dialog"
      aria-modal="true"
      aria-label={`Partilhar ${title}`}
      onClick={onClose}
      className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-orange-600 to-amber-500 text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider opacity-90">
              📲 Kit de Partilha 1-Clique
            </div>
            <h3 className="text-sm font-black truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-black/20 hover:bg-black/35 font-bold shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Link directo */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase text-slate-500">
              Link da Página de Vendas
            </label>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={shareUrl}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-orange-600 hover:opacity-90 text-white text-xs font-black whitespace-nowrap"
              >
                {copied ? '✅ Copiado!' : '📋 Copiar'}
              </button>
            </div>
          </div>

          {/* Botão WhatsApp */}
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow transition"
          >
            <span>💬</span>
            <span>Enviar Agora pelo WhatsApp</span>
          </a>

          {/* QR Code */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col items-center gap-2.5">
            <div className="text-[11px] font-bold text-slate-500">
              QR Code pronto para Stories, Flyers ou Apresentações
            </div>
            <div className="p-2 bg-white rounded-xl shadow-sm border border-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrUrl} alt={`QR Code de ${title}`} className="w-40 h-40" />
            </div>
            <a
              href={qrUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={`qrcode-${slug}.png`}
              className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline"
            >
              📥 Abrir / Guardar QR Code em Alta Resolução
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
