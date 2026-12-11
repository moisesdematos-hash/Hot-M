'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';

interface ReceiptOrder {
  id: string;
  status: string;
  currency: string;
  total_amount_minor: string;
  created_at: string;
}

interface ReceiptItem {
  id: string;
  quantity: number;
  unit_amount_minor: string;
  products?: { title?: string } | null;
}

export default function OrderReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [order, setOrder] = useState<ReceiptOrder | null>(null);
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [customerNif, setCustomerNif] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/v1/orders/${id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Pedido não encontrado');
        setOrder(data.order);
        setItems(data.items || []);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar recibo');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [id]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500">
        Gerando Fatura-Recibo oficial...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3">
        <p className="text-red-600 font-bold">{error || 'Recibo indisponível'}</p>
        <Link href="/dashboard" className="text-xs text-orange-600 hover:underline">
          Voltar ao Painel
        </Link>
      </div>
    );
  }

  const totalFormatted = `${(Number(order.total_amount_minor) / 100).toLocaleString('pt-AO')} ${
    order.currency === 'AOA' ? 'Kz' : order.currency
  }`;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Controles (ocultos na impressão) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customerNif}
              onChange={(e) => setCustomerNif(e.target.value)}
              placeholder="NIF do Comprador (Opcional)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/orders/${id}`}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              &larr; Voltar ao Pedido
            </Link>
            <button
              onClick={() => window.print()}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-md transition"
            >
              🖨️ Imprimir / Salvar em PDF
            </button>
          </div>
        </div>

        {/* Documento Oficial Fatura-Recibo */}
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-xl p-8 sm:p-12 space-y-8">
          <div className="flex items-start justify-between border-b border-slate-200 pb-6">
            <div>
              <h1 className="text-2xl font-black text-orange-600 tracking-tight">HOT-M</h1>
              <p className="text-xs text-slate-500">Plataforma de Infoprodutos &amp; Comércio Digital</p>
              <p className="text-xs text-slate-500">República de Angola</p>
            </div>
            <div className="text-right">
              <span className="text-xs font-black uppercase tracking-wider text-slate-400 block">
                Fatura-Recibo Digital
              </span>
              <span className="font-mono text-sm font-bold text-slate-900">
                #{order.id.slice(0, 8).toUpperCase()}
              </span>
              <span className="block text-xs text-slate-500 mt-1">
                Data: {new Date(order.created_at).toLocaleDateString('pt-AO')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="font-bold text-slate-400 uppercase block">Estado do Pagamento</span>
              <span className="font-black text-emerald-700 text-sm">{order.status}</span>
              <span className="block text-slate-500">Via Multicaixa Express / ProxyPay</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="font-bold text-slate-400 uppercase block">Identificação Fiscal</span>
              <span className="font-bold text-slate-800 text-sm">
                NIF: {customerNif.trim() || 'Consumidor Final'}
              </span>
              <span className="block text-slate-500">Moeda: {order.currency}</span>
            </div>
          </div>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400">
                <th className="py-2">Descrição do Infoproduto</th>
                <th className="py-2 text-center">Qtd</th>
                <th className="py-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {items.length > 0 ? (
                items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-3 font-semibold text-slate-800">
                      {item.products?.title || 'Produto Digital HOT-M'}
                    </td>
                    <td className="py-3 text-center text-slate-600">{item.quantity}</td>
                    <td className="py-3 text-right font-mono font-bold text-slate-900">
                      {(Number(item.unit_amount_minor) / 100).toLocaleString('pt-AO')}{' '}
                      {order.currency === 'AOA' ? 'Kz' : order.currency}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="border-b border-slate-100">
                  <td className="py-3 font-semibold text-slate-800">Acesso a Produto Digital HOT-M</td>
                  <td className="py-3 text-center text-slate-600">1</td>
                  <td className="py-3 text-right font-mono font-bold text-slate-900">{totalFormatted}</td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="flex justify-end pt-2">
            <div className="w-full sm:w-64 p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-300">Total Liquidado</span>
              <span className="text-lg font-black text-emerald-400">{totalFormatted}</span>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 text-center pt-6 border-t border-slate-100">
            Documento emitido eletronicamente pela plataforma HOT-M &bull; Referência Interna: {order.id}
          </p>
        </div>
      </div>
    </div>
  );
}
