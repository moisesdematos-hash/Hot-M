'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import FileDropzone from '@/components/storage/FileDropzone';
import AiImageGeneratorBar from '@/components/ai-studio/AiImageGeneratorBar';
import { NetProfitCalculator } from '@/components/products/NetProfitCalculator';

import type { ProductType } from '@/modules/products/schemas';

export default function NewProductPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [productType, setProductType] = useState<ProductType>('DIGITAL_DOWNLOAD');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [assetFileUrl, setAssetFileUrl] = useState('');
  const [priceAoa, setPriceAoa] = useState('');
  const [enableAutoAffiliate, setEnableAutoAffiliate] = useState(true);
  const [isImprovingCopy, setIsImprovingCopy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleImproveCopyWithAi = async () => {
    if (!title.trim()) {
      setError('Escreva primeiro o nome do produto para a IA melhorar o título e a descrição.');
      return;
    }
    setIsImprovingCopy(true);
    setError(null);
    setAiNotice(null);
    try {
      const res = await fetch('/api/v1/ai-studio/improve-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          productType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível melhorar a copy agora.');
      if (data.title) setTitle(data.title);
      if (data.description) setDescription(data.description);
      setAiNotice('✨ Copy optimizada pela IA gratuitamente! Agora pode publicar com boost de lançamento.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao melhorar copy com IA.');
    } finally {
      setIsImprovingCopy(false);
    }
  };

  const createProduct = async (action: 'DRAFT' | 'AI_STUDIO' | 'PUBLISH') => {
    setError(null);

    if (action === 'PUBLISH') {
      const trimmedPrice = priceAoa.trim();
      if (trimmedPrice === '') {
        setError('⚠️ Para publicar agora, informe o Preço em Kwanzas (ex: 15000 ou 0 para Isca Gratuita).');
        return;
      }
      const numericPrice = Number(trimmedPrice.replace(',', '.'));
      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        setError('⚠️ Informe um preço numérico válido em Kwanzas (maior ou igual a 0).');
        return;
      }
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/v1/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          productType,
          coverImageUrl: coverImageUrl || undefined,
          assetFileUrl: assetFileUrl || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Falha ao criar produto');
      }

      const createdId = data.product?.id as string | undefined;

      // Criar oferta AOA automaticamente se o utilizador informou um preço (0 = gratuito)
      const trimmedPrice = priceAoa.trim();
      if (createdId && trimmedPrice !== '') {
        const numericPrice = Number(trimmedPrice.replace(',', '.'));
        if (Number.isFinite(numericPrice) && numericPrice >= 0) {
          const offerRes = await fetch('/api/v1/pricing/offers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productId: createdId,
              name: numericPrice === 0 ? 'Acesso Gratuito' : 'Oferta Principal',
              isDefault: true,
              prices: [{ currency: 'AOA', amountMinor: Math.round(numericPrice * 100) }],
            }),
          });
          if (!offerRes.ok && action === 'PUBLISH') {
            const offerErr = await offerRes.json().catch(() => ({}));
            throw new Error(offerErr.error || 'Produto guardado como Rascunho, mas falhou ao registar o preço.');
          }
        }
      }

      if (action === 'PUBLISH' && createdId) {
        const pubRes = await fetch(`/api/v1/products/${createdId}/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'PUBLISHED', reason: 'Publicação directa na criação' }),
        });
        const pubData = await pubRes.json().catch(() => ({}));
        if (!pubRes.ok) {
          throw new Error(
            pubData.error ||
              'Produto guardado como Rascunho (DRAFT). Complete os requisitos (preço e ficheiro/aulas) em Meus Produtos para publicar.'
          );
        }

        // Benefício de lançamento: activar Programa de Afiliados (30%) automaticamente se seleccionado
        if (enableAutoAffiliate) {
          try {
            await fetch('/api/v1/affiliates/programs', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                productId: createdId,
                commissionPercentage: 30,
                isActive: true,
              }),
            });
          } catch {
            // Não bloquear a publicação se afiliados falharem
          }
        }

        router.push('/marketplace');
        router.refresh();
        return;
      }

      if (action === 'AI_STUDIO' && createdId) {
        const defaultTab =
          productType === 'COURSE'
            ? 'WHITEBOARD'
            : productType === 'AI_AGENT' || productType === 'SAAS' || productType === 'WEBSITE'
            ? 'TEMPLATES_AGENTS'
            : 'EBOOK';
        router.push(`/dashboard/products/${createdId}/ai-studio?tab=${defaultTab}`);
      } else {
        router.push('/dashboard/products');
      }
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado ao criar produto');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createProduct('DRAFT');
  };

  return (
    <div className="max-w-2xl mx-auto p-6 pb-24 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline mb-2 inline-block">
          ← Voltar para Meus Produtos
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Criar Novo Produto</h1>
        <p className="text-sm text-slate-500">
          Cadastre um download digital, curso online, SaaS, site/app, agente de IA ou assinatura
        </p>
      </div>

      {/* Pacote de Benefícios Automáticos para Produtos Novos */}
      <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50/80 via-orange-50/50 to-amber-50/70 dark:from-emerald-950/30 dark:via-slate-900 dark:to-amber-950/20 space-y-2.5">
        <div className="text-xs font-black text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
          🎁 Benefícios Automáticos de Lançamento HOT-M (Grátis para Produtos Novos)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          <div>🚀 <strong>Boost 7 Dias no Hotplace:</strong> +45° nas primeiras 72h e +25° até ao 7.º dia.</div>
          <div>🆕 <strong>Selo &ldquo;Novo Lançamento&rdquo;:</strong> destaque visual na vitrine e no filtro Novos.</div>
          <div>✨ <strong>Copy IA Grátis:</strong> melhore título e descrição em 1 clique abaixo.</div>
          <div>🤝 <strong>Afiliados 1-Clique:</strong> centenas de vendedores podem divulgar o seu produto já hoje.</div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-sm border border-red-200 dark:border-red-900">
          {error}
        </div>
      )}
      {aiNotice && (
        <div className="p-3.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-900">
          {aiNotice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="title">
            Nome do Produto *
          </label>
          <input
            id="title"
            type="text"
            required
            value={title}
            onChange={(e) => {
              const val = e.target.value;
              setTitle(val);
              if (val.trim() === '') {
                setDescription('');
                setCoverImageUrl('');
                setAssetFileUrl('');
                setPriceAoa('');
                setAiNotice(null);
              }
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            placeholder="Ex: Guia Completo de Finanças em Angola"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="productType">
            Formato do Produto *
          </label>
          <select
            id="productType"
            value={productType}
            onChange={(e) => setProductType(e.target.value as ProductType)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            <option value="DIGITAL_DOWNLOAD">Arquivo Digital para Download (E-book, PDF, Template)</option>
            <option value="COURSE">Curso Online em Vídeo / Área de Membros</option>
            <option value="SAAS">SaaS / Software / Aplicativo Web (Acesso ou Licença)</option>
            <option value="WEBSITE">Site / Landing Page / Loja Pronta (Link ou Código)</option>
            <option value="AI_AGENT">Agente de IA / Automação / Skill (SKILL.md, Prompts, JSON)</option>
            <option value="SUBSCRIPTION">Assinatura / Comunidade VIP / Mentoria Recorrente</option>
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-sm font-medium" htmlFor="description">
              Descrição do Produto
            </label>
            <button
              type="button"
              disabled={isImprovingCopy || !title.trim()}
              onClick={() => void handleImproveCopyWithAi()}
              className="px-3 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-[11px] font-black shadow-xs disabled:opacity-50 transition"
            >
              {isImprovingCopy ? '✨ A melhorar...' : '✨ Melhorar Título & Descrição com IA'}
            </button>
          </div>
          <textarea
            id="description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            placeholder="Descreva detalhadamente os benefícios do produto..."
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="coverImage">
            Capa do Produto — Imagem ou Vídeo Curto Automático (MP4/WebM no Hotplace)
          </label>
          <FileDropzone
            bucket="product_covers"
            label="Arraste uma imagem (JPG/PNG/WebP) ou vídeo curto (MP4/WebM)"
            helperText="Imagem até 5 MB • Vídeo curto até 20 MB (corre automaticamente 8s em loop no Hotplace!)"
            accept="image/*,video/mp4,video/webm"
            onUploaded={(res) => {
              if (res.publicUrl) setCoverImageUrl(res.publicUrl);
            }}
          />
          <AiImageGeneratorBar
            subject={title}
            context={description}
            purpose="PRODUCT_COVER"
            defaultAspectRatio="16:9"
            buttonLabel="✨ Gerar Capa Profissional IA (2 cr.)"
            onGenerated={(url) => setCoverImageUrl(url)}
          />
          {coverImageUrl && !/\.(mp4|webm)(\?.*)?$/i.test(coverImageUrl) && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={coverImageUrl}
              alt="Pré-visualização da capa"
              className="w-full max-w-xs h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
            />
          )}
          <input
            id="coverImage"
            type="url"
            value={coverImageUrl}
            onChange={(e) => setCoverImageUrl(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            placeholder="Ou cole a URL da imagem ou vídeo MP4/WebM: https://exemplo.com/preview.mp4"
          />
        </div>

        {productType !== 'COURSE' && (
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="assetFile">
              {productType === 'SAAS'
                ? 'URL de Acesso ao SaaS / App ou Pacote de Instalação'
                : productType === 'WEBSITE'
                ? 'URL do Site / Demonstração ou Código-Fonte (ZIP)'
                : productType === 'SUBSCRIPTION'
                ? 'Link da Comunidade / Área VIP ou Guia de Boas-Vindas'
                : 'Arquivo para Entrega (Upload Direto Seguro ou Link)'}
            </label>
            <FileDropzone
              bucket="digital_assets"
              label={
                productType === 'SAAS' || productType === 'WEBSITE'
                  ? 'Opcional: arraste o ZIP do projeto, manual ou licença aqui'
                  : 'Arraste o PDF, E-book, ZIP ou Planilha aqui'
              }
              helperText="Até 50 MB • Guardado no cofre privado com proteção anti-pirataria"
              onUploaded={(res) => setAssetFileUrl(res.path)}
            />
            <input
              id="assetFile"
              type="text"
              value={assetFileUrl}
              onChange={(e) => setAssetFileUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              placeholder={
                productType === 'SAAS'
                  ? 'Ex: https://meu-saas.com/ativar ou products/guia-licenca.pdf'
                  : productType === 'WEBSITE'
                  ? 'Ex: https://meu-site.vercel.app ou products/template-site.zip'
                  : 'Ex: products/ebook.pdf ou https://drive.google.com/...'
              }
            />
            <p className="text-xs text-slate-500">
              {productType === 'SAAS' || productType === 'WEBSITE'
                ? 'Após o pagamento confirmado, o comprador recebe acesso imediato a este link/arquivo e pode configurar planos recorrentes em Assinaturas & Webhooks.'
                : 'O envio direto guarda o arquivo no bucket privado digital_assets (links temporários de 15 min) ou você pode colar um link externo (Google Drive, Dropbox, Notion).'}
            </p>
            <div className="p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong>📌 Política de Links Externos (YouTube / Google Drive):</strong> Use ficheiros até <strong>15 MB</strong> no Cofre HOT-M (50 MB PRO). Para ficheiros maiores no <strong>Google Drive/Dropbox</strong>, configure como <em>«Qualquer pessoa com o link pode ver»</em>. Mantenha o link sempre activo ({' '}
              <Link href="/terms#hospedagem-externa" target="_blank" className="underline font-bold">
                ver regras completas
              </Link>
              ).
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-sm font-medium" htmlFor="priceAoa">
            Preço Principal em Kwanzas (AOA) <span className="text-xs text-slate-500">(opcional para rascunho; obrigatório para publicar já)</span>
          </label>
          <input
            id="priceAoa"
            type="number"
            min="0"
            step="1"
            value={priceAoa}
            onChange={(e) => setPriceAoa(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            placeholder="Ex: 15000 (ou 0 para Isca Gratuita)"
          />
          {priceAoa.trim() !== '' && <NetProfitCalculator priceAoa={Number(priceAoa) || 0} />}
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer text-xs">
          <input
            type="checkbox"
            checked={enableAutoAffiliate}
            onChange={(e) => setEnableAutoAffiliate(e.target.checked)}
            className="mt-0.5 rounded accent-orange-600"
          />
          <span>
            <strong className="text-slate-900 dark:text-white">
              🤝 Activar Programa de Afiliados (30% comissão) automaticamente ao publicar
            </strong>
            <span className="block text-[11px] text-slate-500 mt-0.5">
              Coloca o seu produto no Mercado de Afiliação para acelerar as primeiras vendas. Pode alterar a percentagem depois.
            </span>
          </span>
        </label>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-xs font-bold border border-red-200 dark:border-red-900">
            {error}
          </div>
        )}

        <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={isLoading || !title.trim()}
            onClick={() => void createProduct('AI_STUDIO')}
            className="w-full rounded-lg bg-slate-950 hover:bg-slate-900 px-4 py-2.5 text-sm font-black text-white focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 transition"
          >
            {isLoading ? 'A criar...' : '✨ Guardar e Estúdio IA'}
          </button>
          <button
            type="submit"
            disabled={isLoading || !title.trim()}
            className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 transition"
          >
            {isLoading ? 'Salvando...' : 'Salvar Rascunho'}
          </button>
          <button
            type="button"
            disabled={isLoading || !title.trim()}
            onClick={() => void createProduct('PUBLISH')}
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-black text-white focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-50 transition shadow-md"
          >
            {isLoading ? 'A publicar...' : '🚀 Publicar Agora'}
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
          ℹ️ Para usar <strong>🚀 Publicar Agora</strong>, preencha o <strong>Preço (AOA)</strong> e o ficheiro/link de entrega. Também pode guardar como rascunho e publicar depois em{' '}
          <Link href="/dashboard/products" className="text-orange-600 font-semibold hover:underline">
            Meus Produtos
          </Link>
          .
        </p>
      </form>
    </div>
  );
}
