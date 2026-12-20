'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';

interface SaasLicenseItem {
  id: string;
  licenseKey: string;
  productId: string;
  buyerEmail: string | null;
  orderId: string | null;
  planName: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'EXPIRED';
  maxActivations: number;
  activationCount: number;
  expiresAt: string | null;
  revokeReason: string | null;
  createdAt: string;
}

export default function ProductLicensesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);
  const [productTitle, setProductTitle] = useState<string>('');
  const [licenses, setLicenses] = useState<SaasLicenseItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedAiSnippet, setCopiedAiSnippet] = useState(false);
  const [aiBillingMode, setAiBillingMode] = useState<'HYBRID' | 'PRODUCER' | 'BUYER' | 'BYOK'>('HYBRID');
  const [aiMonthlyQuota, setAiMonthlyQuota] = useState('100');
  const [aiTestLoading, setAiTestLoading] = useState(false);
  const [aiTestReply, setAiTestReply] = useState<string | null>(null);
  const [apiOrigin, setApiOrigin] = useState('https://hot-m.vercel.app');
  const [activeLicenseTab, setActiveLicenseTab] = useState<'KEYS' | 'AI_CLOUD' | 'CODE'>('KEYS');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setApiOrigin(window.location.origin);
    }
  }, []);

  // Manual license form
  const [buyerEmail, setBuyerEmail] = useState('');
  const [planName, setPlanName] = useState('Licença Comercial');
  const [maxActivations, setMaxActivations] = useState('3');
  const [expiresInDays, setExpiresInDays] = useState('');

  const loadLicenses = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/v1/products/${productId}/licenses`);
      const data = await res.json();
      if (res.ok) {
        setProductTitle(data.product?.title || 'Produto SaaS');
        setLicenses(data.licenses || []);
      } else {
        setError(data.error || 'Erro ao carregar licenças');
      }
    } catch {
      setError('Falha de ligação ao servidor.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadLicenses();
  }, [loadLicenses]);

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/licenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerEmail: buyerEmail.trim() || null,
          planName: planName.trim() || 'Licença Comercial',
          maxActivations: Number(maxActivations) || 1,
          expiresInDays: expiresInDays.trim() === '' ? null : Number(expiresInDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar licença');

      setSuccess(`🔑 Chave gerada com sucesso: ${data.license?.licenseKey}`);
      setBuyerEmail('');
      await loadLicenses();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar chave de licença');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleChangeStatus(licenseId: string, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') {
    if (status === 'REVOKED' && !confirm('Tem a certeza que deseja revogar permanentemente esta licença?')) {
      return;
    }
    setUpdatingId(licenseId);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/licenses`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao actualizar estado');
      setSuccess(`✅ Estado da licença actualizado para ${status}.`);
      await loadLicenses();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao actualizar licença');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleResetActivations(licenseId: string) {
    if (!confirm('Libertar todos os domínios/dispositivos activados nesta chave? O cliente poderá activar num novo domínio imediatamente.')) {
      return;
    }
    setUpdatingId(licenseId);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/licenses`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseId, action: 'RESET_ACTIVATIONS' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao libertar domínios');
      setSuccess('🔄 Domínios/dispositivos libertados com sucesso! Activações repostas para 0.');
      await loadLicenses();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao libertar domínios');
    } finally {
      setUpdatingId(null);
    }
  }

  function handleCopyKey(key: string) {
    navigator.clipboard.writeText(key).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  const verifySnippet = `const res = await fetch('${apiOrigin}/api/v1/licenses/verify', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    licenseKey: 'HOTM-XXXX-XXXX-XXXX',
    productId: '${productId}',
    instanceId: 'dominio-ou-id-dispositivo',
    activate: true
  })
});
const data = await res.json();
// data.valid === true -> liberar acesso ao SaaS!`;

  function handleCopySnippet() {
    navigator.clipboard.writeText(verifySnippet).catch(() => {});
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  }

  const activeCount = licenses.filter((l) => l.status === 'ACTIVE').length;
  const revokedCount = licenses.filter((l) => l.status === 'REVOKED' || l.status === 'SUSPENDED').length;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 pb-24 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline font-semibold">
            &larr; Voltar para Os Meus Produtos
          </Link>
          <h1 className="text-2xl font-black mt-1 tracking-tight">
            🔑 Motor Nativo de Licenças SaaS
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Produto: <strong className="text-slate-900 dark:text-white">{productTitle || '...'}</strong> — chaves{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono">
              HOTM-XXXX-XXXX-XXXX
            </code>{' '}
            geradas automaticamente em cada venda e revogadas em caso de reembolso.
          </p>
        </div>
        <Link
          href={`/dashboard/products/${productId}/webhooks`}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          🔌 Configurar Webhooks
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-bold text-slate-500 uppercase">Total de Licenças</div>
          <div className="text-2xl font-black mt-1">{licenses.length}</div>
        </div>
        <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20">
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase">Activas</div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{activeCount}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-bold text-slate-500 uppercase">Suspensas / Revogadas</div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">{revokedCount}</div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm font-semibold">
          ⚠️ {error}
        </div>
      )}
      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
          {success}
        </div>
      )}

      {/* Navegação Simplificada em 3 Abas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'KEYS' as const, label: `🔑 1. Chaves & Emissão (${licenses.length})` },
          { id: 'AI_CLOUD' as const, label: '☁️ 2. HOT-M AI Cloud Híbrido' },
          { id: 'CODE' as const, label: '💻 3. Código de Integração' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveLicenseTab(t.id)}
            className={`py-2.5 px-4 rounded-xl text-xs font-black transition ${
              activeLicenseTab === t.id
                ? 'bg-orange-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ABA 1: Chaves & Emissão */}
      {activeLicenseTab === 'KEYS' && (
      <div className="space-y-6">
      {/* Manual License Generator */}
      <form
        onSubmit={handleCreateManual}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-xs"
      >
        <div>
          <h2 className="font-black text-base">➕ Emitir Nova Chave de Licença Manual</h2>
          <p className="text-xs text-slate-500">
            Ideal para clientes VIP, licenças White-Label, empresas ou demonstrações. Se o e-mail já tiver conta na HOT-M, a chave aparece automaticamente na Biblioteca dele.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">E-mail do Cliente (opcional)</label>
            <input
              type="email"
              value={buyerEmail}
              onChange={(e) => setBuyerEmail(e.target.value)}
              placeholder="cliente@empresa.ao"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Nome do Plano</label>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="Ex: Licença White-Label"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Máx. Activações / Domínios</label>
            <input
              type="number"
              min="1"
              max="1000"
              value={maxActivations}
              onChange={(e) => setMaxActivations(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Validade em Dias (vazio = Vitalícia)</label>
            <input
              type="number"
              min="1"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              placeholder="Vitalícia"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isCreating}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black transition disabled:opacity-50"
        >
          {isCreating ? 'A gerar chave...' : '🔑 Gerar Chave HOTM-XXXX'}
        </button>
      </form>

      {/* Licenses List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-black text-base">📋 Chaves Emitidas ({licenses.length})</h2>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">A carregar licenças...</div>
        ) : licenses.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-3xl">🔑</div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              Ainda não existem chaves emitidas para este produto.
            </p>
            <p className="text-xs text-slate-500">
              Assim que um comprador pagar no Hotplace, a chave é gerada automaticamente aqui — ou pode emitir uma chave manual acima.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {licenses.map((lic) => (
              <div
                key={lic.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="px-2.5 py-1 rounded-lg bg-slate-900 text-emerald-400 font-mono text-xs font-black tracking-wider">
                      {lic.licenseKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyKey(lic.licenseKey)}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {copiedKey === lic.licenseKey ? '✅ Copiada!' : '📋 Copiar'}
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        lic.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                          : lic.status === 'SUSPENDED'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
                      }`}
                    >
                      {lic.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      <strong>Plano:</strong> {lic.planName}
                    </span>
                    <span>
                      <strong>Cliente:</strong> {lic.buyerEmail || 'Avulsa (sem e-mail)'}
                    </span>
                    <span>
                      <strong>Activações:</strong> {lic.activationCount}/{lic.maxActivations}
                    </span>
                    <span>
                      <strong>Validade:</strong>{' '}
                      {lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString('pt-AO') : 'Vitalícia'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {lic.activationCount > 0 && (
                    <button
                      type="button"
                      disabled={updatingId === lic.id}
                      onClick={() => void handleResetActivations(lic.id)}
                      className="px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50"
                      title="Limpar domínios/dispositivos antigos para o cliente activar num novo domínio"
                    >
                      🔄 Libertar Domínios
                    </button>
                  )}
                  {lic.status === 'ACTIVE' ? (
                    <button
                      type="button"
                      disabled={updatingId === lic.id}
                      onClick={() => void handleChangeStatus(lic.id, 'SUSPENDED')}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-50"
                    >
                      ⏸️ Suspender
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingId === lic.id}
                      onClick={() => void handleChangeStatus(lic.id, 'ACTIVE')}
                      className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                    >
                      ▶️ Reactivar
                    </button>
                  )}
                  {lic.status !== 'REVOKED' && (
                    <button
                      type="button"
                      disabled={updatingId === lic.id}
                      onClick={() => void handleChangeStatus(lic.id, 'REVOKED')}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                    >
                      🚫 Revogar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      )}

      {/* ABA 3: Código de Integração */}
      {activeLicenseTab === 'CODE' && (
      <div className="p-6 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-slate-950 text-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-sm text-indigo-300">
              ⚡ Validar Licença no teu SaaS (API Pública CORS Pronta)
            </h2>
            <p className="text-xs text-slate-400">
              Cola este código no teu aplicativo para validar qualquer chave em tempo real:
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0"
          >
            {copiedSnippet ? '✅ Copiado!' : '📋 Copiar Código'}
          </button>
        </div>
        <pre className="p-4 rounded-xl bg-black/60 text-emerald-300 text-xs font-mono overflow-x-auto leading-relaxed">
          {verifySnippet}
        </pre>
      </div>
      )}

      {/* ABA 2: HOT-M AI Cloud Híbrido — IA Nativa para o SaaS/App do Produtor */}
      {activeLicenseTab === 'AI_CLOUD' && (() => {
        const quotaNum = Math.max(1, Number(aiMonthlyQuota) || 100);
        const firstActiveKey =
          licenses.find((l) => l.status === 'ACTIVE')?.licenseKey || 'HOTM-XXXX-XXXX-XXXX';
        const aiCloudSnippet = `// HOT-M AI Cloud Híbrido — Sem precisar de chave OpenAI/Groq no teu SaaS!
const res = await fetch('${apiOrigin}/api/v1/ai-cloud/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    licenseKey: userLicenseKey, // ex.: "${firstActiveKey}"
    billingMode: '${aiBillingMode}', // HYBRID | PRODUCER | BUYER | BYOK
    monthlyQuota: ${quotaNum}, // chamadas/mês pagas pelo produtor antes de passar ao comprador
    systemPrompt: 'És o assistente inteligente de ${productTitle || 'meu produto'}.',
    prompt: userMessage,
  }),
});
const data = await res.json();
if (data.success) {
  console.log('Resposta IA:', data.content);
  console.log('Cobrança:', data.billing); // { billedTo, usedThisMonth, remainingQuota }
}`;

        async function handleTestAiCloud() {
          const activeLic = licenses.find((l) => l.status === 'ACTIVE');
          if (!activeLic) {
            setError('Gere primeiro pelo menos 1 chave ACTIVE acima para testar o HOT-M AI Cloud.');
            return;
          }
          setAiTestLoading(true);
          setAiTestReply(null);
          setError(null);
          try {
            const res = await fetch('/api/v1/ai-cloud/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                licenseKey: activeLic.licenseKey,
                billingMode: aiBillingMode === 'BYOK' ? 'HYBRID' : aiBillingMode,
                monthlyQuota: quotaNum,
                prompt: `Diz em 1 frase curta que o HOT-M AI Cloud está ligado ao produto "${productTitle || 'SaaS'}".`,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Falha ao testar HOT-M AI Cloud');
            setAiTestReply(
              `✅ [${data.model}] ${data.content} (Cobrança: ${data.billing?.billedTo} • Uso mês: ${data.billing?.usedThisMonth}/${data.billing?.monthlyQuota})`
            );
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Erro no teste HOT-M AI Cloud');
          } finally {
            setAiTestLoading(false);
          }
        }

        return (
          <div className="p-6 rounded-2xl border-2 border-emerald-500/40 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/50 text-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                  🤖 HOT-M AI CLOUD HÍBRIDO • ZERO CHAVES EXTERNAS • COBRANÇA EM KWANZAS
                </span>
                <h2 className="font-black text-base text-white mt-0.5">
                  ⚡ Fornecer IA da HOT-M direto no teu Produto / SaaS
                </h2>
                <p className="text-xs text-slate-300">
                  Não precisas de cartão em dólares nem conta OpenAI/Groq. A própria chave <code className="text-emerald-300">HOTM-XXXX</code> autentica a IA e bloqueia automaticamente se houver reembolso!
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={aiTestLoading}
                  onClick={() => void handleTestAiCloud()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black disabled:opacity-50"
                >
                  {aiTestLoading ? '⏳ A testar...' : '🧪 Testar IA Agora'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(aiCloudSnippet);
                    setCopiedAiSnippet(true);
                    setTimeout(() => setCopiedAiSnippet(false), 2000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  {copiedAiSnippet ? '✅ Copiado!' : '📋 Copiar Código IA'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Modo de Cobrança Híbrido
                </label>
                <select
                  value={aiBillingMode}
                  onChange={(e) =>
                    setAiBillingMode(e.target.value as 'HYBRID' | 'PRODUCER' | 'BUYER' | 'BYOK')
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                >
                  <option value="HYBRID">⚖️ Híbrido (Quota do Produtor → depois Comprador)</option>
                  <option value="PRODUCER">⚡ Incluído (100% Créditos do Produtor)</option>
                  <option value="BUYER">💳 Comprador (100% Créditos do Cliente)</option>
                  <option value="BYOK">🔐 BYOK (Chave própria do cliente VIP)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Quota Mensal Incluída por Licença (chamadas/mês)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={aiMonthlyQuota}
                  onChange={(e) => setAiMonthlyQuota(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                />
              </div>
            </div>

            {aiTestReply && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 font-semibold">
                {aiTestReply}
              </div>
            )}

            <pre className="p-4 rounded-xl bg-black/60 text-emerald-300 text-xs font-mono overflow-x-auto leading-relaxed">
              {aiCloudSnippet}
            </pre>
          </div>
        );
      })()}
    </div>
  );
}
