'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface RecoveryItem {
  orderId: string;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  amountFormatted: string;
  entity: string;
  reference: string;
  expiresAt: string | null;
  createdAt: string;
  whatsappMessage: string;
  whatsappUrl: string;
}

export default function WhatsAppRecoveryDashboardPage() {
  const [items, setItems] = useState<RecoveryItem[]>([]);
  const [totalPending, setTotalPending] = useState('0 Kz');
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/v1/marketing/recovery');
        const data = await res.json();
        if (res.ok) {
          setItems(data.items || []);
          setTotalPending(data.totalPendingMajor || '0 Kz');
        } else {
          setError(data.error || 'Erro ao carregar recuperação de vendas.');
        }
      } catch {
        setError('Erro de conexão.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  async function handleCopy(item: RecoveryItem) {
    try {
      await navigator.clipboard.writeText(item.whatsappMessage);
      setCopiedId(item.orderId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <Link href="/dashboard" className="text-xs text-orange-600 hover:underline">
            &larr; Voltar ao Painel
          </Link>
          <h1 className="text-2xl font-black mt-1">💬 Recuperação de Vendas via WhatsApp</h1>
          <p className="text-sm text-slate-500">
            Recupere clientes que geraram referência Multicaixa Express e ainda não concluíram o pagamento.
          </p>
        </div>

        <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-2.5 text-right">
          <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">
            Potencial de Recuperação
          </span>
          <span className="text-xl font-black text-emerald-700 dark:text-emerald-300">{totalPending}</span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 text-sm">
          ⚠️ {error}
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-slate-500 text-sm">Carregando referências pendentes...</div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <span className="text-3xl">🎉</span>
          <h2 className="font-bold text-base">Nenhum pagamento pendente no momento!</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Assim que um cliente gerar uma referência Multicaixa para um dos seus produtos e ainda não tiver pago, ele aparecerá aqui com mensagem pronta para 1 clique no WhatsApp.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item.orderId}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-base">{item.buyerName}</span>
                  <span className="text-xs text-slate-500">({item.buyerEmail})</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    PENDENTE MULTICAIXA
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Produto: <strong>{item.productTitle}</strong> &bull; Valor: <strong>{item.amountFormatted}</strong>
                </p>
                <p className="text-xs font-mono text-slate-500">
                  Entidade: {item.entity} &bull; Ref: {item.reference}
                  {item.expiresAt && ` • Expira: ${new Date(item.expiresAt).toLocaleString('pt-AO')}`}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleCopy(item)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  {copiedId === item.orderId ? '✓ Copiado!' : '📋 Copiar Texto'}
                </button>
                <a
                  href={item.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5"
                >
                  <span>💬</span> Enviar no WhatsApp
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
