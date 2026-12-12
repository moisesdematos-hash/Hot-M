'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

interface ApiKeyMeta {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
}

const SCOPE_OPTIONS: Array<{ id: string; label: string; hint: string }> = [
  { id: 'marketplace:read', label: 'Ler Marketplace', hint: 'Pesquisar produtos e comissões' },
  { id: 'products:write', label: 'Criar Produtos', hint: 'Publicar produtos, preços e cupons' },
  { id: 'ai_studio:write', label: 'AI Studio', hint: 'Gerar e-books, cursos, templates (consome créditos)' },
  { id: 'affiliates:write', label: 'Afiliar-se', hint: 'Entrar em programas e gerar links /r/' },
  { id: 'analytics:read', label: 'Ler Métricas', hint: 'Saldo, créditos e links ativos' },
];

export default function DeveloperConsolePage() {
  const [keys, setKeys] = useState<ApiKeyMeta[]>([]);
  const [name, setName] = useState('Claude Desktop');
  const [scopes, setScopes] = useState<string[]>(SCOPE_OPTIONS.map((s) => s.id));
  const [newKey, setNewKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [origin, setOrigin] = useState('https://hot-m.vercel.app');
  const [copied, setCopied] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/developer/api-keys');
      const data = await res.json();
      if (res.ok) setKeys(data.keys || []);
      else setError(data.error || 'Erro ao carregar chaves');
    } catch {
      setError('Falha de conexão');
    }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    void loadKeys();
  }, [loadKeys]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    setNewKey(null);
    try {
      const res = await fetch('/api/v1/developer/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), scopes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar chave');
      setNewKey(data.apiKey);
      await loadKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar chave');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    if (!confirm('Revogar esta chave? Qualquer agente que a utilize perde acesso imediatamente.')) return;
    const res = await fetch(`/api/v1/developer/api-keys?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || 'Erro ao revogar');
    await loadKeys();
  }

  function copy(text: string, label: string) {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 1800);
    });
  }

  const keyForSnippet = newKey || 'hotm_sk_live_SUA_CHAVE';
  const mcpUrl = `${origin}/api/v1/mcp`;

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        'hot-m': {
          command: 'npx',
          args: ['-y', 'mcp-remote', mcpUrl, '--header', `Authorization: Bearer ${keyForSnippet}`],
        },
      },
    },
    null,
    2
  );

  const curlSnippet = `curl -X POST ${origin}/api/v1/agent-gateway \\
  -H "Authorization: Bearer ${keyForSnippet}" \\
  -H "Content-Type: application/json" \\
  -d '{"tool":"hotm_create_and_publish_ebook","arguments":{"title":"Guia de Finanças Pessoais em Angola","priceKwanza":9500,"chaptersCount":4,"commissionPercentage":30}}'`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            🔌 Developer & AI Gateway
          </span>
          <h1 className="text-2xl sm:text-3xl font-black mt-0.5">Ligar Claude, ChatGPT e Agentes 24/7</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Gere chaves seguras para que IAs externas criem e-books, cursos, templates e links de afiliado na sua conta, sem estar presente.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition self-start"
        >
          &larr; Voltar ao Painel
        </Link>
      </div>

      {error && <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-sm">⚠️ {error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Create key */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-2 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4"
        >
          <h2 className="text-sm font-black">🔑 Nova Chave de Agente</h2>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Nome do agente</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Claude Desktop, n8n 24/7"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-500">Permissões</span>
            {SCOPE_OPTIONS.map((s) => (
              <label key={s.id} className="flex items-start gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopes.includes(s.id)}
                  onChange={(e) =>
                    setScopes((prev) => (e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)))
                  }
                  className="mt-0.5"
                />
                <span>
                  <strong>{s.label}</strong> <span className="text-slate-500">— {s.hint}</span>
                </span>
              </label>
            ))}
            <p className="text-[11px] text-emerald-600 font-semibold pt-1">
              🔒 Chaves de agentes nunca podem alterar IBAN nem solicitar saques.
            </p>
          </div>
          <button
            type="submit"
            disabled={isCreating || scopes.length === 0 || name.trim().length < 2}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black transition disabled:opacity-50"
          >
            {isCreating ? 'Gerando...' : 'Gerar Chave Segura'}
          </button>

          {newKey && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 space-y-2">
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                ⚠️ Copie agora — esta chave não volta a ser mostrada.
              </p>
              <code className="block text-[11px] break-all font-mono bg-white dark:bg-slate-950 p-2 rounded-lg">{newKey}</code>
              <button
                type="button"
                onClick={() => copy(newKey, 'key')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold"
              >
                {copied === 'key' ? '✓ Copiada' : 'Copiar chave'}
              </button>
            </div>
          )}
        </form>

        {/* Key list */}
        <div className="lg:col-span-3 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3">
          <h2 className="text-sm font-black">Chaves ativas ({keys.length}/10)</h2>
          {keys.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma chave criada ainda.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {keys.map((k) => (
                <div key={k.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">{k.name}</div>
                    <div className="text-[11px] font-mono text-slate-500">{k.prefix}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {k.scopes.map((s) => (
                        <span key={s} className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-400">{new Date(k.createdAt).toLocaleDateString('pt-AO')}</span>
                    <button
                      onClick={() => handleRevoke(k.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                    >
                      Revogar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Integration guides */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black">🤖 Claude Desktop / Cursor (MCP)</h3>
            <button onClick={() => copy(claudeConfig, 'mcp')} className="text-[11px] font-bold text-indigo-300">
              {copied === 'mcp' ? '✓ Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Cole em <code>claude_desktop_config.json</code> (Definições → Developer → Edit Config) e reinicie o Claude. Endpoint MCP: <code>{mcpUrl}</code>
          </p>
          <pre className="text-[11px] overflow-x-auto bg-black/40 p-3 rounded-xl">{claudeConfig}</pre>
        </div>

        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black">⚙️ n8n / Make / Cron (REST)</h3>
            <button onClick={() => copy(curlSnippet, 'curl')} className="text-[11px] font-bold text-indigo-300">
              {copied === 'curl' ? '✓ Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Agende esta chamada para correr sozinha todos os dias. ChatGPT Custom GPT: importe <code>{origin}/api/openapi.json</code>.
          </p>
          <pre className="text-[11px] overflow-x-auto bg-black/40 p-3 rounded-xl whitespace-pre-wrap">{curlSnippet}</pre>
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs space-y-2">
        <h3 className="text-sm font-black">🧰 Ferramentas disponíveis para a IA</h3>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-600 dark:text-slate-300">
          <li><code>hotm_discover_marketplace</code> — pesquisar produtos e comissões</li>
          <li><code>hotm_create_and_publish_ebook</code> — e-book completo + página + afiliados</li>
          <li><code>hotm_create_and_publish_course</code> — curso com módulos e aulas no LMS</li>
          <li><code>hotm_create_template_or_agent</code> — template ou pacote de agente IA</li>
          <li><code>hotm_join_affiliate_program</code> — afiliar-se e obter link /r/</li>
          <li><code>hotm_create_flash_coupon</code> — cupom de desconto</li>
          <li><code>hotm_get_account_overview</code> — saldo, créditos e links</li>
        </ul>
        <p className="text-slate-500 pt-1">
          Descoberta automática: <a href="/llms.txt" className="text-indigo-600 underline">/llms.txt</a> •{' '}
          <a href="/api/openapi.json" className="text-indigo-600 underline">/api/openapi.json</a>
        </p>
      </div>
    </div>
  );
}
