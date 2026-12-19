'use client';

import React, { useMemo, useState } from 'react';
import type {
  GeneratedSellableAgent,
  GeneratedSellableTemplate,
  SellableTemplateFormat,
} from '@/modules/ai-studio/template-agent-builder';
import {
  AI_TEMPLATES_CATALOG,
  buildReadyAiTemplateAsset,
  type ReadyAiTemplateSpec,
  type TemplateCatalogCategory,
} from '@/modules/ai-studio/ai-templates-catalog';

interface TemplateAgentBuilderPanelProps {
  productId: string;
  productTitle: string;
}

export default function TemplateAgentBuilderPanel({
  productId,
  productTitle,
}: TemplateAgentBuilderPanelProps) {
  const [kind, setKind] = useState<'TEMPLATE' | 'AI_AGENT'>('AI_AGENT');
  const [title, setTitle] = useState(productTitle || '');
  const [niche, setNiche] = useState('Negócios & Vendas em Angola');
  const [format, setFormat] = useState<SellableTemplateFormat>('NOTION_WORKSPACE');
  const [channel, setChannel] = useState('WhatsApp Business + Web + HOT-M');
  const [targetAudience, setTargetAudience] = useState('Empreendedores, lojas e PMEs em Angola e CPLP');

  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [asset, setAsset] = useState<GeneratedSellableTemplate | GeneratedSellableAgent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<'ALL' | TemplateCatalogCategory>('ALL');
  const [showCatalog, setShowCatalog] = useState(true);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return AI_TEMPLATES_CATALOG.filter((item) => {
      if (catalogCategory !== 'ALL' && item.category !== catalogCategory) return false;
      if (!q) return true;
      const hay = `${item.code} ${item.name} ${item.category} ${item.summary}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
  }, [catalogSearch, catalogCategory]);

  function handleLoadReadyTemplate(spec: ReadyAiTemplateSpec) {
    const built = buildReadyAiTemplateAsset(spec);
    setKind('TEMPLATE');
    setTitle(`${spec.code} — ${spec.name}`);
    setNiche(spec.category);
    setFormat(spec.format);
    setAsset(built);
    setError(null);
    setSuccess(
      `✅ Template [${spec.code}] "${spec.name}" carregado (0 créditos)! Pode baixar (.md), copiar ou publicar direto na entrega do produto abaixo.`
    );
  }

  function handlePrefillForAi(spec: ReadyAiTemplateSpec) {
    setKind('TEMPLATE');
    setTitle(`${spec.code} — ${spec.name}`);
    setNiche(spec.category);
    setFormat(spec.format);
    setError(null);
    setSuccess(
      `✨ Formulário preenchido com [${spec.code}] "${spec.name}". Ajuste o público/formato se quiser e clique em Gerar com IA.`
    );
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setSuccess(null);

    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `tmpl_${crypto.randomUUID()}`
          : `tmpl_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetch('/api/v1/ai-studio/template-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          kind,
          title: title.trim() || productTitle,
          niche: niche.trim() || 'Negócios Digitais',
          format,
          channel,
          targetAudience,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar pacote');
      setAsset(data.asset);
      setSuccess(
        kind === 'TEMPLATE'
          ? '🧩 Template comercial gerado! Pode descarregar o ficheiro ou publicar direto na entrega do produto.'
          : '🤖 Agente de IA + 5 Skills gerados! Pronto para descarregar (SKILL.md / JSON) ou publicar na entrega do produto.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar pacote');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handlePublishToProduct() {
    if (!asset) return;
    setIsPublishing(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/v1/ai-studio/template-agent/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, asset }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao publicar na entrega');
      setSuccess(`🚀 ${data.message}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar na entrega');
    } finally {
      setIsPublishing(false);
    }
  }

  function downloadFile(fileName: string, content: string, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyContent(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Biblioteca Pronta: 20 Templates de Inteligência Artificial (001–020) */}
      <section className="p-5 rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-50/50 via-white to-indigo-50/40 dark:from-emerald-950/20 dark:via-slate-900 dark:to-indigo-950/20 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
              📚 CATÁLOGO OFICIAL HOT-M • 0 CRÉDITOS • PRONTOS PARA VENDER
            </span>
            <h2 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
              📚 Biblioteca Oficial HOT-M — {AI_TEMPLATES_CATALOG.length} Templates Profissionais
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Escolha qualquer template abaixo (IA 001–020, Dev 036–050, E-books 051–065 ou Web Design 086–100) para carregar em 1 clique e publicar na entrega do produto.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Pesquisar código ou nome..."
              className="w-48 sm:w-56 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => setShowCatalog((v) => !v)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold hover:border-orange-500 transition"
            >
              {showCatalog ? 'Ocultar ▲' : `Mostrar (${AI_TEMPLATES_CATALOG.length}) ▼`}
            </button>
          </div>
        </div>

        {showCatalog && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL' as const, label: `✨ Todos (${AI_TEMPLATES_CATALOG.length})` },
                {
                  id: 'Inteligência Artificial' as const,
                  label: `🤖 Inteligência Artificial (${AI_TEMPLATES_CATALOG.filter((t) => t.category === 'Inteligência Artificial').length})`,
                },
                {
                  id: 'Desenvolvimento de Software' as const,
                  label: `💻 Desenvolvimento de Software (${AI_TEMPLATES_CATALOG.filter((t) => t.category === 'Desenvolvimento de Software').length})`,
                },
                {
                  id: 'E-books' as const,
                  label: `📘 E-books (${AI_TEMPLATES_CATALOG.filter((t) => t.category === 'E-books').length})`,
                },
                {
                  id: 'Web Design' as const,
                  label: `🎨 Web Design (${AI_TEMPLATES_CATALOG.filter((t) => t.category === 'Web Design').length})`,
                },
              ]
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCatalogCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                  catalogCategory === cat.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        {showCatalog && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 max-h-[440px] overflow-y-auto pr-1">
            {filteredCatalog.map((spec) => (
              <div
                key={spec.code}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-2.5 hover:border-emerald-500 transition"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      #{spec.code}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                      {spec.suggestedPriceKz.toLocaleString('pt-AO')} Kz
                    </span>
                  </div>
                  <h3 className="font-black text-xs text-slate-900 dark:text-white leading-snug">
                    {spec.emoji} {spec.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {spec.summary}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleLoadReadyTemplate(spec)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black transition"
                  >
                    ⚡ Carregar Pronto
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrefillForAi(spec)}
                    title="Preencher formulário para personalizar com IA"
                    className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-[11px] font-bold transition"
                  >
                    ✨ IA
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-2xl border-2 border-indigo-500/30 bg-white dark:bg-slate-900 space-y-5 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              ⚡ FÁBRICA DE ATIVOS PRONTOS A VENDER • 5 CRÉDITOS (ADMIN ILIMITADO)
            </span>
            <h2 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
              Gerador de Templates &amp; Agentes de IA + Skills
            </h2>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => {
                setKind('AI_AGENT');
                setAsset(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-black transition ${
                kind === 'AI_AGENT'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🤖 Agente IA &amp; Skills
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('TEMPLATE');
                setAsset(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-black transition ${
                kind === 'TEMPLATE'
                  ? 'bg-orange-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🧩 Template Vendável
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold mb-1">
              {kind === 'AI_AGENT' ? 'Nome do Agente de IA *' : 'Nome do Template *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'AI_AGENT'
                  ? 'Ex: Agente Closer WhatsApp para Imobiliárias'
                  : 'Ex: Sistema Notion Financeiro PME Angola'
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Nicho / Setor *</label>
            <input
              type="text"
              required
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex: Clínicas, Imobiliária, Restaurantes, E-commerce..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
            />
          </div>

          {kind === 'TEMPLATE' ? (
            <div>
              <label className="block font-bold mb-1">Formato do Ficheiro</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as SellableTemplateFormat)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
              >
                <option value="NOTION_WORKSPACE">📋 Workspace Notion (Markdown importável)</option>
                <option value="SPREADSHEET_CSV">📊 Planilha Excel / Google Sheets (.csv)</option>
                <option value="LANDING_PAGE_HTML">🌐 Landing Page de Vendas (.html)</option>
                <option value="OPERATIONAL_KIT">✅ Kit Operacional (SOPs &amp; Checklists)</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block font-bold mb-1">Canal de Operação</label>
              <input
                type="text"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                placeholder="WhatsApp Business, Web, n8n, ChatGPT..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
              />
            </div>
          )}

          <div>
            <label className="block font-bold mb-1">Público-Alvo Comprador</label>
            <input
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isGenerating}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-orange-600 hover:from-indigo-500 hover:to-orange-500 text-white text-sm font-black shadow-lg disabled:opacity-50 transition"
        >
          {isGenerating
            ? '⚡ Gerando Pacote Comercial com IA...'
            : kind === 'AI_AGENT'
            ? '🤖 Gerar Agente IA + 5 Skills + SKILL.md + JSON'
            : '🧩 Gerar Template Pronto a Vender'}
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-bold text-red-700 dark:text-red-300">
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {success}
        </div>
      )}

      {/* Preview & Export Actions */}
      {asset && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {asset.kind === 'TEMPLATE' ? `🧩 ${asset.title}` : `🤖 ${asset.agentName}`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{asset.summary}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              {asset.kind === 'TEMPLATE' ? (
                <button
                  type="button"
                  onClick={() => downloadFile(asset.fileName, asset.rawContent, asset.mimeType)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  📥 Baixar {asset.fileName}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => downloadFile('SKILL.md', asset.skillMarkdown, 'text/markdown')}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                  >
                    📥 Baixar SKILL.md
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile('agent-blueprint.json', asset.agentBlueprintJson, 'application/json')
                    }
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500"
                  >
                    📥 Baixar JSON (n8n/API)
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={isPublishing}
                onClick={() => void handlePublishToProduct()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow transition disabled:opacity-50"
              >
                {isPublishing ? '📤 Publicando...' : '🚀 Publicar na Entrega do Produto'}
              </button>
            </div>
          </div>

          {asset.kind === 'TEMPLATE' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {asset.sections.map((s, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  >
                    <strong className="block text-slate-900 dark:text-white">{s.name}</strong>
                    <span className="text-slate-500">{s.purpose}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Conteúdo Pronto ({asset.fileName})</span>
                  <button
                    type="button"
                    onClick={() => copyContent('tpl', asset.rawContent)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800"
                  >
                    {copiedKey === 'tpl' ? '✓ Copiado!' : '📋 Copiar'}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-slate-950 text-emerald-300 text-xs overflow-x-auto max-h-80 font-mono whitespace-pre-wrap">
                  {asset.rawContent}
                </pre>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>🧠 System Prompt Blindado</span>
                  <button
                    type="button"
                    onClick={() => copyContent('sys', asset.systemPrompt)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800"
                  >
                    {copiedKey === 'sys' ? '✓ Copiado!' : '📋 Copiar Prompt'}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-slate-950 text-amber-200 text-xs overflow-x-auto font-mono whitespace-pre-wrap">
                  {asset.systemPrompt}
                </pre>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase text-indigo-600">
                  ⚡ 5 Skills Executáveis Incluídas
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {asset.skills.map((sk, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <span className="font-mono font-black text-indigo-600 dark:text-indigo-400">
                        {idx + 1}. {sk.name}
                      </span>
                      <p className="text-slate-600 dark:text-slate-300">
                        <strong>Gatilho:</strong> {sk.trigger}
                      </p>
                      <p className="text-slate-500">
                        <strong>Passos:</strong> {sk.steps.join(' → ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
