'use client';

import React, { useState } from 'react';

interface ProductShareModalProps {
  title: string;
  slug: string;
  priceLabel?: string;
  onClose: () => void;
}

export function ProductShareModal({
  title,
  slug,
  priceLabel,
  onClose,
}: ProductShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [generatingPoster, setGeneratingPoster] = useState(false);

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

  // #3 Gerador Automático de Cartaz Vertical PNG (1080x1920) para Status WhatsApp & Instagram Stories
  const handleDownloadStoryPoster = () => {
    setGeneratingPoster(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Fundo gradiente premium HOT-M
      const bg = ctx.createLinearGradient(0, 0, 1080, 1920);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(0.45, '#1e1b4b');
      bg.addColorStop(1, '#9a3412');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1920);

      // Círculos decorativos subtis
      ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
      ctx.beginPath();
      ctx.arc(920, 260, 290, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.beginPath();
      ctx.arc(160, 1620, 320, 0, Math.PI * 2);
      ctx.fill();

      // Selo HOT-M Oficial no topo
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.roundRect(330, 130, 420, 78, 39);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔥 OFERTA OFICIAL HOT-M', 540, 181);

      // Cartão central branco translúcido
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(80, 310, 920, 960, 48);
      ctx.fill();
      ctx.stroke();

      // Título do produto com quebra de linha automática
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px sans-serif';
      ctx.textAlign = 'center';
      const words = title.split(/\s+/);
      const lines: string[] = [];
      let currentLine = '';
      for (const word of words) {
        const test = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(test).width > 800 && currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = test;
        }
      }
      if (currentLine) lines.push(currentLine);

      let y = 470;
      for (const line of lines.slice(0, 5)) {
        ctx.fillText(line, 540, y);
        y += 84;
      }

      // Badge de Preço / Acesso
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(220, 930, 640, 110, 28);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(priceLabel ? `⚡ ${priceLabel}` : '⚡ ACESSO IMEDIATO', 540, 1000);

      // Benefícios / Gateways Angola
      ctx.fillStyle = '#fed7aa';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('✓ Multicaixa Express  •  ✓ Referência ATM', 540, 1125);
      ctx.fillText('✓ PayPay África  •  ✓ Entrega Automática', 540, 1185);

      // Rodapé com link directo
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.roundRect(90, 1380, 900, 190, 36);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('📲 GARANTA AGORA NO LINK:', 540, 1455);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px monospace';
      const shortDisplayUrl = shareUrl.replace(/^https?:\/\//, '').slice(0, 44);
      ctx.fillText(shortDisplayUrl, 540, 1525);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('HOT-M • Plataforma Oficial de Infoprodutos de Angola', 540, 1780);

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `cartaz-stories-${slug}.png`;
      a.click();
    } finally {
      setGeneratingPoster(false);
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

          {/* Botão WhatsApp + #3 Gerador de Cartaz PNG p/ Stories */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow transition"
            >
              <span>💬</span>
              <span>Enviar no WhatsApp</span>
            </a>
            <button
              type="button"
              disabled={generatingPoster}
              onClick={handleDownloadStoryPoster}
              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow transition disabled:opacity-50"
            >
              <span>🎨</span>
              <span>{generatingPoster ? 'A gerar PNG...' : 'Baixar Cartaz Stories'}</span>
            </button>
          </div>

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
