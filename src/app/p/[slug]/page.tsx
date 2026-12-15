'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import OfficialTrustBar from '@/components/trust/OfficialTrustBar';

interface CourseModulePreview {
  id: string;
  title: string;
  lessons: Array<{ id: string; title: string }>;
}

interface BundleItemPreview {
  id: string;
  title: string;
  product_type: string;
}

interface SalesPagePayload {
  product: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    productType: string;
    coverImageUrl: string;
    creatorName: string;
    offerId: string | null;
    priceFormatted: string;
    currency: string;
    isFree?: boolean;
  };
  salesPage: {
    headline: string;
    subheadline: string;
    vslVideoUrl: string;
    ctaText: string;
    accentColor: string;
    guaranteeDays: number;
    benefits: string[];
    faq: Array<{ question: string; answer: string }>;
  };
  reviews: Array<{
    id: string;
    author_name: string;
    rating: number;
    comment: string;
    created_at?: string;
  }>;
  reviewStats?: {
    count: number;
    averageRating: number | null;
  };
  courseModules?: CourseModulePreview[];
  bundleItems?: BundleItemPreview[];
}

function getFormatMeta(productType: string): {
  badge: string;
  delivery: string;
  audience: string[];
  steps: Array<{ title: string; detail: string }>;
} {
  switch (productType) {
    case 'COURSE':
      return {
        badge: '🎓 Curso Online em Vídeo (Área de Membros LMS)',
        delivery: 'Acesso imediato às aulas + Certificado HOT-M',
        audience: [
          'Quem deseja aprender passo a passo com aulas práticas no telemóvel ou computador.',
          'Profissionais e empreendedores em Angola e CPLP que querem dominar o tema com método estruturado.',
          'Iniciantes e intermédios que procuram acompanhamento claro, materiais de apoio e certificado oficial.',
        ],
        steps: [
          { title: '1. Garanta a sua vaga', detail: 'Finalize em segundos com Multicaixa Express, Referência ATM, PayPay ou PayPal.' },
          { title: '2. Acesso instantâneo no LMS', detail: 'Receba login automático na Biblioteca HOT-M logo após a confirmação.' },
          { title: '3. Assista e conquiste o certificado', detail: 'Estude ao seu ritmo, tire dúvidas com o Tutor IA e emita o seu certificado verificável.' },
        ],
      };
    case 'SAAS':
      return {
        badge: '💻 SaaS / Software / Aplicação Digital',
        delivery: 'Ativação imediata e licença oficial na Biblioteca',
        audience: [
          'Empresas, freelancers e equipas que querem automatizar tarefas e ganhar produtividade.',
          'Empreendedores que procuram uma ferramenta pronta a usar sem precisar programar do zero.',
          'Negócios em Angola e CPLP que desejam pagar em Kwanzas com suporte em Português.',
        ],
        steps: [
          { title: '1. Ative a sua licença', detail: 'Pagamento seguro em Kwanzas (Multicaixa) ou moeda internacional.' },
          { title: '2. Receba os acessos na hora', detail: 'Link de ativação, instruções e credenciais liberados automaticamente na Biblioteca.' },
          { title: '3. Comece a operar hoje', detail: 'Configure em minutos e aproveite atualizações e suporte dedicado.' },
        ],
      };
    case 'WEBSITE':
      return {
        badge: '🌐 Site / Landing Page / Loja Pronta',
        delivery: 'Pacote completo + guia de publicação imediata',
        audience: [
          'Empreendedores e agências que precisam de um site ou loja profissional no ar rapidamente.',
          'Negócios locais que querem presença digital moderna pronta a converter clientes.',
          'Criadores que desejam economizar semanas de design e programação.',
        ],
        steps: [
          { title: '1. Adquira o pacote completo', detail: 'Checkout rápido via Multicaixa Express, Referência ou PayPal.' },
          { title: '2. Descarregue todos os ficheiros', detail: 'Acesso imediato ao código/templates e guia passo a passo na Biblioteca HOT-M.' },
          { title: '3. Personalize e publique', detail: 'Troque textos, cores e contactos e coloque o seu site no ar no mesmo dia.' },
        ],
      };
    case 'AI_AGENT':
      return {
        badge: '🤖 Agente de IA / Automação / Skill Pack',
        delivery: 'Download imediato de prompts, skills e fluxos prontos',
        audience: [
          'Profissionais que querem multiplicar a sua produção diária com Inteligência Artificial.',
          'Empresas e criadores que precisam de agentes prontos para vendas, marketing ou atendimento.',
          'Utilizadores que querem resultados imediatos sem perder horas a testar prompts.',
        ],
        steps: [
          { title: '1. Desbloqueie o Agente / Pack', detail: 'Confirmação instantânea pelo seu método de pagamento preferido.' },
          { title: '2. Baixe as Skills e instruções', detail: 'Tudo organizado na sua Biblioteca HOT-M com guia de instalação simples.' },
          { title: '3. Coloque a IA a trabalhar por si', detail: 'Ative os fluxos prontos e economize horas todas as semanas.' },
        ],
      };
    case 'SUBSCRIPTION':
      return {
        badge: '💎 Assinatura VIP / Comunidade Recorrente',
        delivery: 'Acesso contínuo a conteúdos, atualizações e comunidade',
        audience: [
          'Membros que querem acompanhamento contínuo, novidades mensais e networking qualificado.',
          'Profissionais comprometidos com evolução constante e acesso prioritário a ferramentas.',
          'Quem prefere suporte próximo e atualizações regulares sem custo surpresa.',
        ],
        steps: [
          { title: '1. Entre para o Clube VIP', detail: 'Ativação simples e segura diretamente pela plataforma HOT-M.' },
          { title: '2. Acesso liberado na hora', detail: 'Entre imediatamente na área exclusiva de membros na sua Biblioteca.' },
          { title: '3. Aproveite benefícios mensais', detail: 'Receba novos materiais, sessões e atualizações continuamente.' },
        ],
      };
    default:
      return {
        badge: '📘 E-book / Material Digital para Download',
        delivery: 'Download seguro e imediato (PDF / ZIP / Material Oficial)',
        audience: [
          'Quem procura um guia completo, prático e direto ao ponto para aplicar ainda hoje.',
          'Leitores em Angola e CPLP que querem conteúdo de alta qualidade acessível no telemóvel ou PC.',
          'Pessoas que valorizam aprendizagem rápida com exemplos reais, receitas ou planos passo a passo.',
        ],
        steps: [
          { title: '1. Conclua o pedido em segundos', detail: 'Pague por Multicaixa Express, Referência ATM, PayPay África ou PayPal.' },
          { title: '2. Download imediato e seguro', detail: 'O ficheiro oficial fica disponível na hora na sua Biblioteca HOT-M e por e-mail.' },
          { title: '3. Consulte sempre que quiser', detail: 'Acesso vitalício para ler offline em qualquer smartphone, tablet ou computador.' },
        ],
      };
  }
}

function isVideoMediaUrl(url: string): boolean {
  const lower = (url || '').toLowerCase();
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.includes('.mp4?') ||
    lower.includes('.webm?')
  );
}

export default function PublicSalesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const [data, setData] = useState<SalesPagePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const refCode = new URLSearchParams(window.location.search).get('ref');
      if (refCode && refCode.trim()) {
        sessionStorage.setItem('hotm_aff_ref', refCode.trim());
      }
    }
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/v1/sales-pages/${encodeURIComponent(slug)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Página não encontrada');
        setData(json);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar página de vendas.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [slug]);

  async function handleBuyNow() {
    if (!data?.product.offerId) {
      router.push('/marketplace');
      return;
    }

    setIsCheckingOut(true);
    try {
      const res = await fetch('/api/v1/pricing/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offerId: data.product.offerId,
          currency: data.product.currency || 'AOA',
        }),
      });
      const json = await res.json();
      if (res.ok && json.quote?.quoteId) {
        router.push(`/checkout/${json.quote.quoteId}`);
      } else {
        setError(json.error || 'Não foi possível iniciar o checkout.');
      }
    } catch {
      setError('Erro de conexão ao iniciar checkout.');
    } finally {
      setIsCheckingOut(false);
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Carregando detalhes completos do produto...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white p-6 text-center space-y-4">
        <h1 className="text-2xl font-black">Oferta não encontrada</h1>
        <p className="text-sm text-slate-400">{error}</p>
        <Link href="/marketplace" className="text-orange-400 font-bold text-sm hover:underline">
          Explorar o Hotplace HOT-M &rarr;
        </Link>
      </div>
    );
  }

  const { product, salesPage, reviews, reviewStats, courseModules = [], bundleItems = [] } = data;
  const accent = salesPage.accentColor || '#ea580c';
  const formatMeta = getFormatMeta(product.productType);
  const descriptionParagraphs = (product.description || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const totalLessons = courseModules.reduce((acc, m) => acc + m.lessons.length, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-white pb-24 sm:pb-12">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 py-3 px-4 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="font-black text-lg tracking-tight text-orange-500 shrink-0" title="Ir para a página inicial">
              HOT-M
            </Link>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => router.back()}
                title="Voltar"
                aria-label="Voltar"
                className="w-7 h-7 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white flex items-center justify-center text-xs font-bold transition"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => router.forward()}
                title="Avançar"
                aria-label="Avançar"
                className="w-7 h-7 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white flex items-center justify-center text-xs font-bold transition"
              >
                →
              </button>
            </div>
            <span className="hidden sm:inline text-xs text-slate-500 truncate">
              / {product.title}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/marketplace"
              className="hidden sm:inline-flex px-3 py-2 rounded-xl border border-slate-800 text-xs font-bold text-slate-300 hover:border-slate-600 transition"
            >
              ← Hotplace
            </Link>
            <button
              onClick={handleBuyNow}
              disabled={isCheckingOut}
              style={{ backgroundColor: accent }}
              className="px-4 py-2 rounded-xl text-xs font-black text-white shadow-md hover:opacity-90 transition"
            >
              {isCheckingOut
                ? 'Abrindo...'
                : product.isFree
                ? '🎁 Baixar Grátis'
                : `Comprar • ${product.priceFormatted}`}
            </button>
          </div>
        </div>
      </header>

      {/* Hero + Media (VSL or Autoplay Video Cover or Image) */}
      <section className="max-w-5xl mx-auto px-4 pt-10 pb-12 text-center space-y-6">
        <div className="flex items-center justify-center flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-orange-300 border border-white/10">
            {formatMeta.badge}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-900 text-slate-300 border border-slate-800">
            🇦🇴 Por {product.creatorName}
          </span>
          {reviewStats && reviewStats.count > 0 && reviewStats.averageRating !== null && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
              ★ {reviewStats.averageRating.toFixed(1)} ({reviewStats.count} avaliações)
            </span>
          )}
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight max-w-4xl mx-auto">
          {salesPage.headline}
        </h1>

        <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
          {salesPage.subheadline}
        </p>

        {/* VSL Video, MP4/WebM Cover Video, or High-Res Cover Image */}
        <div className="max-w-3xl mx-auto rounded-2xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-900 aspect-video">
          {salesPage.vslVideoUrl ? (
            salesPage.vslVideoUrl.includes('youtube.com') ||
            salesPage.vslVideoUrl.includes('youtu.be') ||
            salesPage.vslVideoUrl.includes('vimeo.com') ? (
              <iframe
                src={
                  salesPage.vslVideoUrl.includes('youtube.com/watch?v=')
                    ? salesPage.vslVideoUrl.replace('watch?v=', 'embed/')
                    : salesPage.vslVideoUrl.includes('youtu.be/')
                    ? salesPage.vslVideoUrl.replace('youtu.be/', 'youtube.com/embed/')
                    : salesPage.vslVideoUrl
                }
                title={product.title}
                className="w-full h-full border-0"
                allowFullScreen
              />
            ) : (
              <video src={salesPage.vslVideoUrl} controls className="w-full h-full object-contain bg-black" />
            )
          ) : isVideoMediaUrl(product.coverImageUrl) ? (
            <video
              src={product.coverImageUrl}
              autoPlay
              loop
              muted
              playsInline
              controls
              className="w-full h-full object-cover bg-black"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={product.coverImageUrl}
              alt={product.title}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        {/* Main CTA */}
        <div className="pt-2 space-y-3">
          <div className="text-sm text-slate-400">
            {product.isFree ? 'Acesso Promocional:' : 'Investimento Único:'}{' '}
            <strong className="text-2xl sm:text-3xl font-black text-white">{product.priceFormatted}</strong>
          </div>
          <button
            onClick={handleBuyNow}
            disabled={isCheckingOut}
            style={{ backgroundColor: accent }}
            className="w-full sm:w-auto px-10 py-4 rounded-2xl text-base font-black text-white shadow-xl hover:opacity-95 transition"
          >
            {isCheckingOut
              ? 'Preparando Checkout Seguro...'
              : product.isFree
              ? '🎁 Garantir Acesso Gratuito Agora'
              : `🚀 ${salesPage.ctaText}`}
          </button>
          <p className="text-xs text-slate-400">
            ✓ Multicaixa Express • Referência ATM • PayPay África • PayPal &bull; ✓ Garantia de {salesPage.guaranteeDays} dias
          </p>
        </div>

        {/* 4-Card Technical & Delivery Specs Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-6 text-left">
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-orange-400">⚡ Entrega</span>
            <p className="text-xs font-bold text-white leading-snug">{formatMeta.delivery}</p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">📱 Acesso</span>
            <p className="text-xs font-bold text-white leading-snug">Telemóvel, Tablet ou PC • 24h/dia</p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-sky-400">💳 Pagamento</span>
            <p className="text-xs font-bold text-white leading-snug">Multicaixa Express, ATM, PayPay &amp; PayPal</p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">🛡️ Garantia</span>
            <p className="text-xs font-bold text-white leading-snug">
              {salesPage.guaranteeDays} dias de garantia oficial HOT-M
            </p>
          </div>
        </div>
      </section>

      {/* Section: About the Product — What It Does & Who It Is For */}
      <section className="border-t border-slate-800/80 bg-slate-900/35 py-14 px-4">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-[11px] font-black uppercase tracking-widest text-orange-400">
              📖 Sobre o Produto &amp; O que Faz
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              Tudo o que precisa saber sobre {product.title}
            </h2>
            {descriptionParagraphs.length > 0 ? (
              <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
                {descriptionParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-300 leading-relaxed">
                <strong>{product.title}</strong> foi desenvolvido por <strong>{product.creatorName}</strong> para entregar
                resultados práticos, claros e aplicáveis imediatamente. Todo o conteúdo é disponibilizado de forma segura
                e automática na sua Área de Membros / Biblioteca HOT-M logo após a confirmação do pagamento.
              </p>
            )}
          </div>

          <div className="lg:col-span-5 p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 self-start">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <span>🎯</span> Para quem é este produto?
            </h3>
            <ul className="space-y-3">
              {formatMeta.audience.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
                  <span className="text-orange-400 font-black mt-0.5">▸</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section: How It Works in 3 Steps */}
      <section className="border-t border-slate-800/80 py-14 px-4">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="text-center space-y-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
              ⚡ Como Funciona na Prática
            </span>
            <h2 className="text-2xl font-black">Do pagamento ao acesso em menos de 1 minuto</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {formatMeta.steps.map((step, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2"
              >
                <h3 className="text-sm font-black text-orange-400">{step.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{step.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section: Real Bundle Items (if Combo/Bundle) */}
      {bundleItems.length > 0 && (
        <section className="border-t border-slate-800/80 bg-amber-950/15 py-14 px-4">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="text-center space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-400">
                📦 Pacote Completo ({bundleItems.length} Produtos Incluídos)
              </span>
              <h2 className="text-2xl font-black">Todos os produtos que vai desbloquear neste Combo</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {bundleItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-slate-900 border border-amber-500/30 flex items-center gap-3"
                >
                  <span className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-300 font-black text-xs flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-bold text-white">{item.title}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section: Real Course Modules & Lessons (if COURSE with modules) */}
      {courseModules.length > 0 && (
        <section className="border-t border-slate-800/80 bg-slate-900/40 py-14 px-4">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="text-center space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-sky-400">
                📚 Grade Curricular Oficial
              </span>
              <h2 className="text-2xl font-black">
                {courseModules.length} Módulo(s) • {totalLessons} Aula(s) Estruturadas
              </h2>
            </div>
            <div className="space-y-3">
              {courseModules.map((mod, mIdx) => (
                <div
                  key={mod.id}
                  className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-white">
                      Módulo {mIdx + 1}: {mod.title}
                    </h3>
                    <span className="text-[11px] font-bold text-slate-400 shrink-0">
                      {mod.lessons.length} aula(s)
                    </span>
                  </div>
                  {mod.lessons.length > 0 && (
                    <ul className="space-y-1.5 pl-1">
                      {mod.lessons.map((les, lIdx) => (
                        <li key={les.id} className="text-xs text-slate-300 flex items-center gap-2">
                          <span className="text-sky-400">▶</span>
                          <span>
                            {mIdx + 1}.{lIdx + 1} — {les.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section: Benefits */}
      {salesPage.benefits.length > 0 && (
        <section className="border-t border-slate-800/80 bg-slate-900/50 py-14 px-4">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="text-center space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
                ✅ Benefícios &amp; Entregáveis
              </span>
              <h2 className="text-2xl font-black">O que você vai receber hoje</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {salesPage.benefits.map((b, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3"
                >
                  <span className="text-emerald-400 font-black text-lg">✓</span>
                  <span className="text-sm text-slate-200 leading-relaxed">{b}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section: Verified Reviews & Buyer Testimonials */}
      <section className="border-t border-slate-800/80 max-w-4xl mx-auto py-14 px-4 space-y-6">
        <div className="text-center space-y-2">
          <span className="text-[11px] font-black uppercase tracking-widest text-amber-400">
            ⭐ Prova Social &amp; Depoimentos
          </span>
          <h2 className="text-2xl font-black">Avaliações de Compradores Verificados</h2>
          {reviewStats && reviewStats.count > 0 && reviewStats.averageRating !== null && (
            <p className="text-xs text-slate-400">
              Nota média <strong className="text-amber-300">{reviewStats.averageRating.toFixed(1)} / 5.0</strong> baseada em{' '}
              <strong>{reviewStats.count}</strong> avaliação(ões) reais na HOT-M.
            </p>
          )}
        </div>

        {reviews.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((r) => (
              <div key={r.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm text-white block">{r.author_name}</span>
                    <span className="text-[10px] font-bold text-emerald-400">✓ Compra Verificada HOT-M</span>
                  </div>
                  <span className="text-amber-400 text-xs tracking-wider">{'★'.repeat(Math.max(1, Math.min(5, r.rating)))}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">&ldquo;{r.comment}&rdquo;</p>
                {r.created_at && (
                  <span className="text-[10px] text-slate-500 block">
                    {new Date(r.created_at).toLocaleDateString('pt-AO')}
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 text-center space-y-3">
            <div className="text-2xl">🛡️ ⭐</div>
            <h3 className="text-sm font-black text-white">
              Avaliações 100% Verificadas — Apenas Compradores Reais
            </h3>
            <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
              Na HOT-M não publicamos depoimentos falsos. Assim que adquirir <strong>{product.title}</strong>,
              poderá avaliar o conteúdo diretamente na sua Biblioteca e ajudar outros compradores.
              A sua compra conta com <strong>Garantia Oficial de {salesPage.guaranteeDays} dias</strong>.
            </p>
          </div>
        )}
      </section>

      {/* Section: Guarantee Shield + Final Offer Box */}
      <section className="max-w-4xl mx-auto px-4 pb-14">
        <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950/40 border border-orange-500/30 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase">
              🛡️ Risco Zero • Garantia Protegida
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              Teste por {salesPage.guaranteeDays} dias com garantia incondicional
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Se por qualquer motivo sentir que <strong>{product.title}</strong> não é para si, pode solicitar o
              reembolso diretamente pela plataforma HOT-M dentro do prazo de {salesPage.guaranteeDays} dias — sem burocracia.
            </p>
          </div>
          <div className="md:col-span-5 text-center md:text-right space-y-3">
            <div>
              <span className="text-[11px] text-slate-400 block">Oferta Oficial</span>
              <span className="text-3xl font-black text-white">{product.priceFormatted}</span>
            </div>
            <button
              onClick={handleBuyNow}
              disabled={isCheckingOut}
              style={{ backgroundColor: accent }}
              className="w-full px-6 py-3.5 rounded-2xl text-sm font-black text-white shadow-xl hover:opacity-95 transition"
            >
              {isCheckingOut
                ? 'Abrindo Checkout...'
                : product.isFree
                ? '🎁 Baixar Agora Grátis'
                : `🚀 ${salesPage.ctaText}`}
            </button>
          </div>
        </div>
      </section>

      {/* FAQ */}
      {salesPage.faq.length > 0 && (
        <section className="border-t border-slate-800/80 py-14 px-4">
          <div className="max-w-3xl mx-auto space-y-4">
            <h2 className="text-2xl font-black text-center mb-6">❓ Perguntas Frequentes</h2>
            {salesPage.faq.map((item, idx) => (
              <div key={idx} className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                <h3 className="font-bold text-sm text-orange-400">{item.question}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{item.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Official Trust, WhatsApp Support & Legal Compliance */}
      <section className="max-w-4xl mx-auto px-4 pb-12">
        <OfficialTrustBar
          productTitle={product.title}
          guaranteeDays={salesPage.guaranteeDays}
        />
      </section>

      {/* Sticky Mobile Bottom CTA Bar */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur border-t border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] text-slate-400 block truncate">{product.title}</span>
          <span className="text-base font-black text-white">{product.priceFormatted}</span>
        </div>
        <button
          onClick={handleBuyNow}
          disabled={isCheckingOut}
          style={{ backgroundColor: accent }}
          className="px-5 py-2.5 rounded-xl text-xs font-black text-white shadow-lg shrink-0"
        >
          {isCheckingOut ? 'Abrindo...' : product.isFree ? '🎁 Baixar' : '🚀 Garantir Agora'}
        </button>
      </div>
    </div>
  );
}
