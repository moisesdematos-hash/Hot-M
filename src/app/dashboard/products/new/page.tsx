'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import FileDropzone from '@/components/storage/FileDropzone';

import type { ProductType } from '@/modules/products/schemas';

export default function NewProductPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [productType, setProductType] = useState<ProductType>('DIGITAL_DOWNLOAD');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [assetFileUrl, setAssetFileUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const createProduct = async (openAiStudioAfter: boolean) => {
    setError(null);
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

      if (openAiStudioAfter && data.product?.id) {
        const defaultTab =
          productType === 'COURSE'
            ? 'WHITEBOARD'
            : productType === 'AI_AGENT' || productType === 'SAAS' || productType === 'WEBSITE'
            ? 'TEMPLATES_AGENTS'
            : 'EBOOK';
        router.push(`/dashboard/products/${data.product.id}/ai-studio?tab=${defaultTab}`);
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
    await createProduct(false);
  };

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <Link href="/dashboard/products" className="text-xs text-orange-600 hover:underline mb-2 inline-block">
          ← Voltar para Meus Produtos
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Criar Novo Produto</h1>
        <p className="text-sm text-slate-500">
          Cadastre um download digital, curso online, SaaS, site/app, agente de IA ou assinatura
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-sm border border-red-200 dark:border-red-900">
          {error}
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
            onChange={(e) => setTitle(e.target.value)}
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
          <label className="block text-sm font-medium mb-1" htmlFor="description">
            Descrição do Produto
          </label>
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
          </div>
        )}

        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isLoading || !title.trim()}
            onClick={() => void createProduct(true)}
            className="w-full rounded-lg bg-slate-950 hover:bg-slate-900 px-4 py-2.5 text-sm font-black text-white focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 transition"
          >
            {isLoading ? 'A criar...' : '✨ Guardar e Abrir no Estúdio IA'}
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 transition"
          >
            {isLoading ? 'Salvando Produto...' : 'Salvar como Rascunho (DRAFT)'}
          </button>
        </div>
      </form>
    </div>
  );
}
