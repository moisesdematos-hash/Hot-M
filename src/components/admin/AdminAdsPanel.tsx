'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface AdminAdBanner {
  id: string;
  sponsor_name: string;
  title: string;
  subtitle?: string | null;
  badge_text: string;
  cta_label: string;
  target_url: string;
  image_url?: string | null;
  bg_theme: 'ORANGE' | 'EMERALD' | 'INDIGO' | 'AMBER' | 'SLATE';
  placement: 'HOTPLACE_HERO' | 'LIBRARY_BANNER' | 'DASHBOARD_PARTNER';
  price_aoa_minor: number;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED';
  priority: number;
  starts_at: string;
  expires_at?: string | null;
  impressions_count: number;
  clicks_count: number;
  created_at: string;
}

interface AdsSummary {
  totalRevenueAoaMinor: number;
  activeCount: number;
  totalImpressions: number;
  totalClicks: number;
  avgCtrPercent: number;
}

const PLACEMENT_LABELS: Record<AdminAdBanner['placement'], string> = {
  HOTPLACE_HERO: '🔥 Topo do Hotplace (Hero)',
  LIBRARY_BANNER: '🎓 Biblioteca do Aluno',
  DASHBOARD_PARTNER: '🚀 Parceiro no Painel',
};

export default function AdminAdsPanel() {
  const [ads, setAds] = useState<AdminAdBanner[]>([]);
  const [summary, setSummary] = useState<AdsSummary>({
    totalRevenueAoaMinor: 0,
    activeCount: 0,
    totalImpressions: 0,
    totalClicks: 0,
    avgCtrPercent: 0,
  });
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Formulário de nova campanha B2B / Patrocínio
  const [sponsorName, setSponsorName] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('PATROCINADO');
  const [ctaLabel, setCtaLabel] = useState('Saber Mais');
  const [targetUrl, setTargetUrl] = useState('https://');
  const [imageUrl, setImageUrl] = useState('');
  const [placement, setPlacement] = useState<AdminAdBanner['placement']>('HOTPLACE_HERO');
  const [bgTheme, setBgTheme] = useState<AdminAdBanner['bg_theme']>('ORANGE');
  const [priceAoa, setPriceAoa] = useState('50000');
  const [durationDays, setDurationDays] = useState('30');
  const [priority, setPriority] = useState('10');

  const loadAds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/admin/ads');
      const data = await res.json();
      if (res.ok && data.success) {
        setAds(data.ads || []);
        setSummary(data.summary);
        setMigrationPending(Boolean(data.migrationPending));
      } else {
        setFeedback({ type: 'err', text: data.error || 'Falha ao carregar campanhas.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Erro de rede ao carregar campanhas.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAds();
  }, [loadAds]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/v1/admin/ads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sponsorName,
          title,
          subtitle,
          badgeText,
          ctaLabel,
          targetUrl,
          imageUrl: imageUrl.trim() || null,
          placement,
          bgTheme,
          priceAoa: Number(priceAoa) || 0,
          durationDays: Number(durationDays) || 30,
          priority: Number(priority) || 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Erro ao criar campanha.' });
        return;
      }
      setFeedback({ type: 'ok', text: '✅ Campanha criada e já publicada no espaço escolhido!' });
      setSponsorName('');
      setTitle('');
      setSubtitle('');
      setTargetUrl('https://');
      setImageUrl('');
      await loadAds();
    } catch {
      setFeedback({ type: 'err', text: 'Erro de ligação ao criar campanha.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(ad: AdminAdBanner) {
    const nextStatus = ad.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    const res = await fetch('/api/v1/admin/ads', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: ad.id, status: nextStatus }),
    });
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: nextStatus === 'ACTIVE' ? '▶️ Campanha activada.' : '⏸️ Campanha pausada.',
      });
      await loadAds();
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Remover esta campanha de publicidade?')) return;
    const res = await fetch(`/api/v1/admin/ads?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setFeedback({ type: 'ok', text: '🗑️ Campanha removida.' });
      await loadAds();
    }
  }

  const formatKz = (minor: number) =>
    `${(minor / 100).toLocaleString('pt-AO', { maximumFractionDigits: 0 })} Kz`;

  return (
    <div className="space-y-6">
      {/* KPIs de Publicidade */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-emerald-500">
          <div className="text-[11px] font-bold uppercase text-slate-400">Receita Publicidade</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">
            {formatKz(summary.totalRevenueAoaMinor)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Patrocínios directos B2B &amp; Ads</div>
        </div>
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-orange-500">
          <div className="text-[11px] font-bold uppercase text-slate-400">Campanhas Activas</div>
          <div className="text-2xl font-black text-white mt-1">{summary.activeCount}</div>
          <div className="text-[11px] text-slate-500 mt-1">Em exibição no Hotplace / Biblioteca</div>
        </div>
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-cyan-500">
          <div className="text-[11px] font-bold uppercase text-slate-400">Impressões / Cliques</div>
          <div className="text-2xl font-black text-white mt-1">
            {summary.totalImpressions.toLocaleString('pt-AO')} / {summary.totalClicks.toLocaleString('pt-AO')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Contagem real anti-fraude</div>
        </div>
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 border-t-2 border-t-amber-500">
          <div className="text-[11px] font-bold uppercase text-slate-400">CTR Médio</div>
          <div className="text-2xl font-black text-amber-400 mt-1">{summary.avgCtrPercent}%</div>
          <div className="text-[11px] text-slate-500 mt-1">Taxa de cliques para relatório</div>
        </div>
      </div>

      {migrationPending && (
        <div className="p-4 rounded-2xl bg-amber-950/70 border border-amber-500/40 text-amber-200 text-xs">
          ⚠️ A tabela <code className="font-mono font-bold">hotm_ad_banners</code> ainda não foi aplicada no Supabase de produção. Execute a migration <code className="font-mono">20260402000000_hotm_native_ads_engine.sql</code> no SQL Editor para activar os banners.
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-bold flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/70 border border-red-500/40 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-2">✕</button>
        </div>
      )}

      {/* Formulário Nova Campanha */}
      <form
        onSubmit={handleCreate}
        className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4"
      >
        <div>
          <h2 className="text-base font-black text-white">📣 Nova Campanha HOT-M Ads (Patrocínio Directo)</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Venda espaços nobres no topo do Hotplace ou Biblioteca para marcas angolanas, eventos ou lançamentos em Kwanzas (AOA).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Anunciante / Marca *</label>
            <input
              required
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              placeholder="Ex: Banco BAI / Academia Luanda"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Título do Banner *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Abra a sua Conta Digital em 2 Minutos"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Link de Destino *</label>
            <input
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://... ou /p/slug-do-produto"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Subtítulo / Oferta</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Benefício curto para aumentar cliques..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">URL da Imagem / Logo (Opcional)</label>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://.../banner.png"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Local de Exibição</label>
            <select
              value={placement}
              onChange={(e) => setPlacement(e.target.value as AdminAdBanner['placement'])}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option value="HOTPLACE_HERO">🔥 Topo do Hotplace (Maior Visibilidade)</option>
              <option value="LIBRARY_BANNER">🎓 Biblioteca do Aluno (Discreto)</option>
              <option value="DASHBOARD_PARTNER">🚀 Parceiro no Painel</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Tema Visual</label>
            <select
              value={bgTheme}
              onChange={(e) => setBgTheme(e.target.value as AdminAdBanner['bg_theme'])}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option value="ORANGE">🟠 Laranja HOT-M</option>
              <option value="EMERALD">🟢 Esmeralda / Finanças</option>
              <option value="INDIGO">🟣 Índigo / Tech &amp; IA</option>
              <option value="AMBER">🟡 Âmbar / Lançamento</option>
              <option value="SLATE">⚫ Executivo Escuro</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Valor (Kz)</label>
              <input
                type="number"
                min="0"
                value={priceAoa}
                onChange={(e) => setPriceAoa(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Dias</label>
              <input
                type="number"
                min="1"
                max="365"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Texto do Botão (CTA)</label>
            <input
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Selo</label>
            <input
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Prioridade (1–100)</label>
            <input
              type="number"
              min="1"
              max="100"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || migrationPending}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-black shadow-lg disabled:opacity-50 transition"
          >
            {saving ? 'A publicar...' : '🚀 Publicar Campanha Agora'}
          </button>
        </div>
      </form>

      {/* Tabela de Campanhas */}
      <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
        <h3 className="text-sm font-black text-white">📋 Campanhas Registadas ({ads.length})</h3>
        {loading ? (
          <div className="text-xs text-slate-400 py-8 text-center">A carregar campanhas...</div>
        ) : ads.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center border border-dashed border-slate-800 rounded-xl">
            Nenhuma campanha criada ainda. Crie a primeira acima para começar a monetizar o topo do Hotplace!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 uppercase text-slate-400 font-bold border-b border-slate-800">
                <tr>
                  <th className="p-3">Anunciante &amp; Título</th>
                  <th className="p-3">Local</th>
                  <th className="p-3">Valor</th>
                  <th className="p-3">Desempenho</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3 text-right">Acções</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {ads.map((ad) => {
                  const ctr =
                    ad.impressions_count > 0
                      ? ((ad.clicks_count / ad.impressions_count) * 100).toFixed(2)
                      : '0.00';
                  return (
                    <tr key={ad.id} className="hover:bg-slate-800/40">
                      <td className="p-3">
                        <div className="font-bold text-white">{ad.sponsor_name}</div>
                        <div className="text-slate-400 text-[11px]">{ad.title}</div>
                      </td>
                      <td className="p-3 text-slate-300">{PLACEMENT_LABELS[ad.placement]}</td>
                      <td className="p-3 font-bold text-emerald-400">
                        {formatKz(ad.price_aoa_minor)}
                      </td>
                      <td className="p-3 text-slate-300 font-mono text-[11px]">
                        {ad.impressions_count} imp • {ad.clicks_count} clq ({ctr}%)
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            ad.status === 'ACTIVE'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {ad.status}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(ad)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold"
                        >
                          {ad.status === 'ACTIVE' ? '⏸️ Pausar' : '▶️ Activar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(ad.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-950/70 hover:bg-red-900 text-red-200 text-[11px] font-bold"
                        >
                          🗑️
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
