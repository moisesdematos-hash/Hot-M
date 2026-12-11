'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';

interface WebhookItem {
  id: string;
  targetUrl: string;
  signingSecret: string;
  events: string[];
  isActive: boolean;
  lastStatusCode: number | null;
  lastTriggeredAt: string | null;
}

export default function ProductWebhooksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [targetUrl, setTargetUrl] = useState('');
  const [evPaid, setEvPaid] = useState(true);
  const [evPending, setEvPending] = useState(true);
  const [evRefund, setEvRefund] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/v1/products/${productId}/webhooks`);
      const data = await res.json();
      if (res.ok) setWebhooks(data.webhooks || []);
      else setError(data.error || 'Erro ao carregar webhooks');
    } catch {
      setError('Erro de conexão.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const events: string[] = [];
    if (evPaid) events.push('order.paid');
    if (evPending) events.push('payment.pending');
    if (evRefund) events.push('order.refunded');

    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/products/${productId}/webhooks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: targetUrl.trim(), events }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao cadastrar webhook');

      setSuccess('🔌 Webhook cadastrado! Copie o segredo HMAC para validar as notificações.');
      setTargetUrl('');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar webhook');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleTest(webhookId: string) {
    setTestingId(webhookId);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/webhooks`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccess(
          data.delivered
            ? `✅ Evento de teste entregue com sucesso (HTTP ${data.statusCode})!`
            : `⚠️ Endpoint respondeu com status HTTP ${data.statusCode || 'sem resposta'}.`
        );
        await loadData();
      }
    } finally {
      setTestingId(null);
    }
  }

  async function handleDelete(webhookId: string) {
    if (!confirm('Remover este webhook?')) return;
    await fetch(`/api/v1/products/${productId}/webhooks?webhookId=${webhookId}`, {
      method: 'DELETE',
    });
    await loadData();
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div>
        <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline">
          &larr; Voltar aos Produtos
        </Link>
        <h1 className="text-2xl font-black mt-1">🔌 Webhooks &amp; Integrações (Zapier / Make / n8n)</h1>
        <p className="text-sm text-slate-500">
          Receba notificações em tempo real assinadas com HMAC-SHA256 para automatizar bots de WhatsApp, Telegram, planilhas e CRMs.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 text-sm">
          ⚠️ {error}
        </div>
      )}
      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 text-emerald-700 text-sm">
          {success}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <h2 className="font-bold text-base">Adicionar Novo Endpoint de Webhook</h2>
        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1">URL de Destino (HTTPS) *</label>
          <input
            type="url"
            required
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://hook.eu2.make.com/... ou https://n8n.seudominio.com/webhook/..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-4 text-xs font-semibold">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={evPaid} onChange={(e) => setEvPaid(e.target.checked)} />
            <span>✅ Venda Aprovada (`order.paid`)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={evPending} onChange={(e) => setEvPending(e.target.checked)} />
            <span>⏳ Referência Gerada (`payment.pending`)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={evRefund} onChange={(e) => setEvRefund(e.target.checked)} />
            <span>↩️ Reembolso (`order.refunded`)</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold transition disabled:opacity-50"
        >
          {isSubmitting ? 'Salvando...' : '+ Adicionar Webhook'}
        </button>
      </form>

      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <h2 className="font-bold text-base">Endpoints Configurados</h2>
        {isLoading ? (
          <p className="text-sm text-slate-500">Carregando...</p>
        ) : webhooks.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum webhook cadastrado para este produto.</p>
        ) : (
          <div className="space-y-3">
            {webhooks.map((w) => (
              <div
                key={w.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold break-all">{w.targetUrl}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleTest(w.id)}
                      disabled={testingId === w.id}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold"
                    >
                      {testingId === w.id ? 'Testando...' : '⚡ Enviar Teste'}
                    </button>
                    <button
                      onClick={() => handleDelete(w.id)}
                      className="px-3 py-1.5 rounded-lg text-red-600 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
                <p className="text-[11px] font-mono text-slate-500">
                  Segredo HMAC: <strong className="text-slate-700 dark:text-slate-300">{w.signingSecret}</strong>
                </p>
                <p className="text-[11px] text-slate-500">
                  Eventos: {w.events.join(', ')}
                  {w.lastStatusCode !== null && ` • Último HTTP: ${w.lastStatusCode}`}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
