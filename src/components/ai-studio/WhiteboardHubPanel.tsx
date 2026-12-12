'use client';

import React, { useEffect, useState, useCallback } from 'react';
import WhiteboardVisualEditor, { EditorProjectState } from './WhiteboardVisualEditor';
import EbookEditorialReader from './EbookEditorialReader';
import type {
  AspectRatio,
  CartoonCharacter,
  GeneratedEbook,
  MarketPreset,
  Marketing360Kit,
  VisualStyle,
  WhiteboardScene,
} from '@/modules/ai-studio/whiteboard-service';
import type { WhiteboardProjectRecord } from '@/modules/ai-studio/whiteboard-project-service';
import { inferTopicDefaults } from '@/modules/ai-studio/topic-defaults';

interface WhiteboardHubPanelProps {
  productId: string;
  productTitle: string;
  mode: 'WHITEBOARD' | 'EBOOK';
}

export default function WhiteboardHubPanel({
  productId,
  productTitle,
  mode,
}: WhiteboardHubPanelProps) {
  const [projects, setProjects] = useState<WhiteboardProjectRecord[]>([]);
  const [activeEditor, setActiveEditor] = useState<EditorProjectState | null>(null);
  const [ebook, setEbook] = useState<GeneratedEbook | null>(null);

  // Wizard state
  const [projectType, setProjectType] = useState<'SINGLE_VIDEO' | 'FULL_COURSE'>('SINGLE_VIDEO');
  const [title, setTitle] = useState(productTitle || '');
  const [topic, setTopic] = useState(productTitle || '');
  const [learningObjective, setLearningObjective] = useState(
    'Capacitar o aluno com passo a passo prático e aplicável desde o primeiro dia'
  );
  const [targetAudience, setTargetAudience] = useState(
    () => inferTopicDefaults(productTitle).targetAudience
  );
  const [knowledgeLevel, setKnowledgeLevel] = useState('Iniciante ao Avançado');
  const [tone, setTone] = useState(() => inferTopicDefaults(productTitle).tone);
  const [targetDurationMinutes, setTargetDurationMinutes] = useState<number>(2);
  const [lessonCount, setLessonCount] = useState<number>(5);
  const [voiceType, setVoiceType] = useState<'AUTO' | 'MALE' | 'FEMALE' | 'NONE'>('AUTO');
  const [scriptInput, setScriptInput] = useState('');
  const [uploadedDocName, setUploadedDocName] = useState<string | null>(null);
  const [visualStyle, setVisualStyle] = useState<VisualStyle>('COLORFUL_PREMIUM');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [language, setLanguage] = useState<'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es'>('pt-AO');
  const [character, setCharacter] = useState<CartoonCharacter>('professor');

  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [ebookChaptersCount, setEbookChaptersCount] = useState<number>(() =>
    inferTopicDefaults(productTitle).category === 'CULINARIA' ? 10 : 5
  );
  const [ebookMinWords, setEbookMinWords] = useState<number>(1500);
  const [ebookAuthorName, setEbookAuthorName] = useState<string>('HOT-M Academy');
  const [marketPreset, setMarketPreset] = useState<MarketPreset>('ANGOLA_AOA');
  const [coverTheme, setCoverTheme] = useState<'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE'>('ORANGE');
  const [producerKnowledge, setProducerKnowledge] = useState<string>('');
  const [knowledgeDocName, setKnowledgeDocName] = useState<string | null>(null);
  const [ebookProgress, setEbookProgress] = useState<string | null>(null);
  const [expandingChapterNum, setExpandingChapterNum] = useState<number | null>(null);
  const [reviewingChapterNum, setReviewingChapterNum] = useState<number | null>(null);
  const [savedEbookProjectId, setSavedEbookProjectId] = useState<string | null>(null);
  const [isSavingEbook, setIsSavingEbook] = useState(false);
  const [isPublishingAsset, setIsPublishingAsset] = useState(false);
  const [publishedAssetPath, setPublishedAssetPath] = useState<string | null>(null);
  const [isGeneratingKit, setIsGeneratingKit] = useState(false);
  const [isApplyingSalesPage, setIsApplyingSalesPage] = useState(false);
  const [appliedSalesPageSlug, setAppliedSalesPageSlug] = useState<string | null>(null);
  const [marketingKit, setMarketingKit] = useState<Marketing360Kit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (productTitle) {
      setTitle((prev) => prev || productTitle);
      setTopic((prev) => prev || productTitle);
      const defaults = inferTopicDefaults(productTitle);
      setTargetAudience((prev) =>
        !prev || prev === 'Empreendedores e alunos em Angola' || prev === 'Leitores interessados no tema'
          ? defaults.targetAudience
          : prev
      );
      setTone((prev) => (prev ? prev : defaults.tone));
      if (defaults.category === 'CULINARIA') {
        setEbookChaptersCount((prev) => (prev === 5 ? 10 : prev));
      }
    }
  }, [productTitle]);

  const loadProjects = useCallback(async () => {
    setIsLoadingProjects(true);
    try {
      const res = await fetch(`/api/v1/ai-studio/projects?productId=${encodeURIComponent(productId)}`);
      const data = await res.json();
      if (res.ok) setProjects(data.projects || []);
    } catch {
      // ignore if table not migrated yet
    } finally {
      setIsLoadingProjects(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  function handleDocumentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedDocName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        setScriptInput(content.slice(0, 7500));
      }
    };
    reader.readAsText(file);
  }

  async function handleCreateWhiteboardProject(e: React.FormEvent) {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setSuccess(null);

    try {
      const effectiveScript =
        scriptInput.trim() ||
        `${projectType === 'FULL_COURSE' ? `Curso completo com ${lessonCount} aulas` : 'Vídeo educativo'} sobre ${topic}, nível ${knowledgeLevel}, direcionado para ${targetAudience}. Objetivo educativo: ${learningObjective}. Tom: ${tone}.`;

      // 1. Generate AI Whiteboard Storyboard
      const wbRes = await fetch('/api/v1/ai-studio/whiteboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonTitle: title.trim() || topic.trim(),
          script: effectiveScript,
          avatarName: 'HOT-M Academy',
          visualStyle,
          language,
          character,
          projectType,
          learningObjective: learningObjective.trim(),
          knowledgeLevel,
          tone,
          targetDurationMinutes,
          lessonCount: projectType === 'FULL_COURSE' ? lessonCount : 1,
          voiceType,
        }),
      });
      const wbData = await wbRes.json();
      if (!wbRes.ok) throw new Error(wbData.error || 'Erro ao gerar cenas de Whiteboard');

      const scenes: WhiteboardScene[] = wbData.storyboard.scenes || [];

      // 2. Persist Project in Supabase (graceful fallback if migration pending)
      let persistedId: string | undefined;
      try {
        const projRes = await fetch('/api/v1/ai-studio/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId,
            title: title.trim() || topic.trim(),
            mode: 'WHITEBOARD',
            visualStyle,
            aspectRatio,
            language,
            topic: topic.trim(),
            targetAudience: targetAudience.trim(),
            scenes,
          }),
        });
        const projData = await projRes.json();
        if (projRes.ok && projData.project?.id) {
          persistedId = projData.project.id;
          await loadProjects();
        }
      } catch {
        // Editor still works even before SQL migration is run
      }

      setActiveEditor({
        id: persistedId,
        title: title.trim() || topic.trim(),
        visualStyle,
        aspectRatio,
        language,
        presenterName: 'HOT-M Academy',
        scenes,
      });
      setSuccess('✏️ Projeto Whiteboard criado! Edite qualquer cena, adicione personagens e exporte em HD.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar projeto Whiteboard.');
    } finally {
      setIsGenerating(false);
    }
  }

  function handleKnowledgeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setKnowledgeDocName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        setProducerKnowledge(content.slice(0, 11000));
      }
    };
    reader.readAsText(file);
  }

  async function saveEbookToSupabase(bookToSave: GeneratedEbook, existingId?: string | null): Promise<string | null> {
    setIsSavingEbook(true);
    try {
      if (existingId) {
        const res = await fetch(`/api/v1/ai-studio/projects/${existingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: bookToSave.title,
            ebookContent: bookToSave,
          }),
        });
        if (res.ok) {
          await loadProjects();
          return existingId;
        }
      } else {
        const res = await fetch('/api/v1/ai-studio/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId,
            title: bookToSave.title,
            mode: 'EBOOK',
            visualStyle: 'COLORFUL_PREMIUM',
            aspectRatio: '16:9',
            language,
            topic: topic.trim() || productTitle,
            targetAudience,
            scenes: [],
            ebookContent: bookToSave,
          }),
        });
        const data = await res.json();
        if (res.ok && data.project?.id) {
          setSavedEbookProjectId(data.project.id);
          await loadProjects();
          return data.project.id;
        }
      }
    } catch {
      // graceful fallback
    } finally {
      setIsSavingEbook(false);
    }
    return existingId ?? null;
  }

  async function handleGenerateEbook(e: React.FormEvent) {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    setMarketingKit(null);
    setSavedEbookProjectId(null);
    const safeChapters = Math.min(15, Math.max(1, Number(ebookChaptersCount) || 5));
    const safeMinWords = Math.max(1500, Number(ebookMinWords) || 1500);

    try {
      setEbookProgress(`1/2 — A estruturar sumário de ${safeChapters} capítulos, glossário e quiz...`);

      // Step 1: Generate fast E-book outline (zero timeout)
      const res = await fetch('/api/v1/ai-studio/ebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || productTitle,
          topic: topic.trim() || productTitle,
          targetAudience,
          authorName: ebookAuthorName.trim() || 'HOT-M Academy',
          marketPreset,
          coverTheme,
          producerKnowledge: producerKnowledge.trim() || undefined,
          chaptersCount: safeChapters,
          minWordsPerChapter: safeMinWords,
          language,
          tone,
          outlineOnly: true,
          scenes: activeEditor?.scenes || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao estruturar E-book');

      const draftBook: GeneratedEbook = {
        ...data.ebook,
        authorName: ebookAuthorName.trim() || 'HOT-M Academy',
        marketPreset,
        coverTheme,
      };
      setEbook(draftBook);

      // Step 2: Write each chapter deeply (>= 1500 words) with Anti-Repetition Memory + Smart Anti-429 Pacing
      const completedChapters = [...draftBook.chapters];
      const memoryLog: string[] = [];
      const failedChapterNums: number[] = [];

      for (let i = 0; i < completedChapters.length; i++) {
        const ch = completedChapters[i]!;
        let chData: { content?: string; keyTakeaways?: string[]; wordCount?: number } | null = null;
        let lastChErr = '';

        // Smart pacing between chapters so Groq/free-tier TPM windows do not saturate on Ch. 2
        if (i > 0) {
          setEbookProgress(
            `⏳ Pausa inteligente anti-limite (4s) antes de iniciar o Capítulo ${ch.number} de ${completedChapters.length}...`
          );
          await new Promise((resolve) => setTimeout(resolve, 4000));
        }

        for (let attempt = 1; attempt <= 3; attempt++) {
          setEbookProgress(
            `2/2 — A redigir Capítulo ${ch.number} de ${completedChapters.length}: "${ch.title}"${
              attempt > 1 ? ` (tentativa ${attempt}/3...)` : ''
            } (meta: ≥ ${safeMinWords.toLocaleString('pt-AO')} palavras)...`
          );

          try {
            const chRes = await fetch('/api/v1/ai-studio/ebook/chapter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                bookTitle: draftBook.title,
                topic: topic.trim() || productTitle,
                targetAudience,
                chapterNumber: ch.number,
                totalChapters: completedChapters.length,
                chapterTitle: ch.title,
                chapterFocus: ch.focus || ch.title,
                minWordsPerChapter: safeMinWords,
                language,
                tone,
                marketPreset,
                previousChaptersSummary: memoryLog.join('\n'),
                producerKnowledge: producerKnowledge.trim() || undefined,
              }),
            });
            const parsedCh = await chRes.json().catch(() => ({}));
            if (chRes.ok && parsedCh?.content) {
              chData = parsedCh;
              break;
            }
            lastChErr = parsedCh?.error || `HTTP ${chRes.status}`;
            if (chRes.status === 402) break; // Stop retrying if out of credits

            const isRateLimited =
              chRes.status === 503 ||
              chRes.status === 429 ||
              lastChErr.includes('AI_RATE_LIMITED');
            if (attempt < 3) {
              const waitSec = isRateLimited
                ? Math.min(25, Math.max(10, Number(parsedCh?.retryAfterSeconds || 15)))
                : 5;
              setEbookProgress(
                `⏳ Cota da IA em renovação — a aguardar ${waitSec}s para redigir o Capítulo ${ch.number} automaticamente (tentativa ${
                  attempt + 1
                }/3)...`
              );
              await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
            }
          } catch (chErr: unknown) {
            lastChErr = chErr instanceof Error ? chErr.message : 'Falha de rede';
            if (attempt < 3) {
              await new Promise((resolve) => setTimeout(resolve, 5000));
            }
          }
        }

        if (!chData) {
          failedChapterNums.push(ch.number);
          completedChapters[i] = {
            ...ch,
            content:
              ch.content ||
              `> ⚠️ O Capítulo ${ch.number} encontrou uma falha temporária (${lastChErr}). Clique em "🔄 Reescrever Cap." acima para gerar apenas este capítulo sem perder os restantes.`,
          };
        } else {
          const updatedChapter = {
            ...ch,
            content: chData.content || ch.content,
            keyTakeaways:
              Array.isArray(chData.keyTakeaways) && chData.keyTakeaways.length > 0
                ? chData.keyTakeaways
                : ch.keyTakeaways,
            wordCount: chData.wordCount || 0,
          };
          completedChapters[i] = updatedChapter;
          memoryLog.push(
            `Cap. ${ch.number} (${ch.title}): ${(updatedChapter.keyTakeaways || []).join('; ')}`
          );
        }

        setEbook({
          ...draftBook,
          chapters: [...completedChapters],
        });
      }

      const finalBook: GeneratedEbook = {
        ...draftBook,
        chapters: [...completedChapters],
      };
      await saveEbookToSupabase(finalBook, null);
      if (failedChapterNums.length > 0) {
        setError(
          `Livro guardado com sucesso, mas o(s) capítulo(s) ${failedChapterNums.join(', ')} falharam temporariamente. Use o botão "🔄 Reescrever Cap." em cada um deles.`
        );
      }

      const totalWords = completedChapters.reduce((acc, c) => acc + (c.wordCount || 0), 0);
      setSuccess(
        `📘 E-book completo gerado e guardado no Supabase (${completedChapters.length} capítulos • ${totalWords.toLocaleString('pt-AO')} palavras)!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar E-book.');
    } finally {
      setEbookProgress(null);
      setIsGenerating(false);
    }
  }

  async function handleReviewEbookChapter(chapterNumber: number) {
    if (!ebook) return;
    const chIdx = ebook.chapters.findIndex((c) => c.number === chapterNumber);
    if (chIdx === -1) return;
    const ch = ebook.chapters[chIdx]!;

    setReviewingChapterNum(chapterNumber);
    setError(null);

    try {
      const res = await fetch('/api/v1/ai-studio/ebook/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: ebook.title,
          chapterTitle: ch.title,
          content: ch.content,
          language,
          marketPreset,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro na revisão editorial');

      const nextChapters = [...ebook.chapters];
      nextChapters[chIdx] = {
        ...ch,
        content: data.polishedContent || ch.content,
        wordCount: data.wordCount || ch.wordCount,
        reviewedByEditor: true,
      };
      const updatedBook = { ...ebook, chapters: nextChapters };
      setEbook(updatedBook);
      setSuccess(`🔍 Capítulo ${chapterNumber} revisado pelo Agente Editor-Chefe!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro na revisão editorial.');
    } finally {
      setReviewingChapterNum(null);
    }
  }

  function handleUpdateChapterContent(chapterNumber: number, newContent: string) {
    if (!ebook) return;
    const nextChapters = ebook.chapters.map((ch) =>
      ch.number === chapterNumber
        ? {
            ...ch,
            content: newContent,
            wordCount: newContent.trim().split(/\s+/).filter(Boolean).length,
          }
        : ch
    );
    setEbook({ ...ebook, chapters: nextChapters });
  }

  async function handleGenerateMarketing360Kit() {
    if (!ebook) return;
    setIsGeneratingKit(true);
    setError(null);

    try {
      const summary = ebook.chapters
        .map((c) => `Cap. ${c.number}: ${c.title} — ${c.keyTakeaways.join(', ')}`)
        .join('\n');

      const res = await fetch('/api/v1/ai-studio/marketing-360', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: ebook.title,
          topic: topic.trim() || productTitle,
          targetAudience,
          chaptersSummary: summary,
          marketPreset,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar Kit 360°');

      setMarketingKit(data.kit);
      setAppliedSalesPageSlug(null);
      setSuccess('🚀 Kit de Vendas 360° (Página de Vendas + 5 Anúncios + 3 Mensagens WhatsApp) pronto!');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar Kit 360°.');
    } finally {
      setIsGeneratingKit(false);
    }
  }

  async function handlePublishEbookAssetToProduct() {
    if (!ebook) return;
    if (
      !confirm(
        'Publicar este E-book no bucket privado do Supabase e vinculá-lo como entrega automática pós-compra deste produto?'
      )
    ) {
      return;
    }

    setIsPublishingAsset(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/v1/ai-studio/ebook/publish-asset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          ebook,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao publicar E-book no produto');

      setPublishedAssetPath(data.assetPath || 'vinculado');
      setSuccess(
        '🚀 E-book publicado no bucket privado e vinculado à entrega automática do produto! Quem comprar recebe acesso imediato.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar entrega do E-book.');
    } finally {
      setIsPublishingAsset(false);
    }
  }

  async function handleApplyKitToSalesPage() {
    if (!marketingKit) return;
    if (
      !confirm(
        'Aplicar a Headline, Subheadline e Benefícios do Kit 360° diretamente na Página de Vendas pública (/p/[slug]) deste produto?'
      )
    ) {
      return;
    }

    setIsApplyingSalesPage(true);
    setError(null);
    setSuccess(null);

    try {
      // 1. Fetch product slug first so we can show the live /p/[slug] link
      const infoRes = await fetch(`/api/v1/products/${productId}/sales-page`);
      const infoData = await infoRes.json().catch(() => ({}));

      // 2. Upsert live Sales Page with Kit 360° copy
      const res = await fetch(`/api/v1/products/${productId}/sales-page`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headline: marketingKit.salesPageHeadline.slice(0, 220),
          subheadline: marketingKit.salesPageSubheadline.slice(0, 600),
          ctaText: 'Comprar Agora (Acesso Imediato)',
          accentColor: '#ea580c',
          guaranteeDays: 7,
          benefits: marketingKit.salesPageBullets.slice(0, 12),
          faq: [
            {
              question: 'Como recebo o acesso após o pagamento?',
              answer:
                'Assim que o pagamento (Multicaixa Express, Referência, PayPay ou PayPal) é confirmado, o acesso é liberado automaticamente na sua Biblioteca HOT-M.',
            },
            {
              question: 'Posso baixar o material em PDF para ler offline?',
              answer:
                'Sim! O livro digital inclui layout editorial pronto para leitura e exportação direta em PDF.',
            },
          ],
          isPublished: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao aplicar Kit 360° na Página de Vendas');

      const slug = infoData.productSlug || '';
      setAppliedSalesPageSlug(slug || 'publicada');
      setSuccess(
        slug
          ? `⚡ Página de Vendas atualizada e publicada em /p/${slug}!`
          : '⚡ Copy do Kit 360° aplicada e publicada na Página de Vendas do produto!'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao aplicar na Página de Vendas.');
    } finally {
      setIsApplyingSalesPage(false);
    }
  }

  async function handleExpandEbookChapter(chapterNumber: number) {
    if (!ebook) return;
    const chIdx = ebook.chapters.findIndex((c) => c.number === chapterNumber);
    if (chIdx === -1) return;
    const ch = ebook.chapters[chIdx]!;

    setExpandingChapterNum(chapterNumber);
    setError(null);

    try {
      const currentWords = ch.wordCount || ch.content.trim().split(/\s+/).filter(Boolean).length;
      const targetWords = Math.max(ebookMinWords, currentWords + 650);

      const res = await fetch('/api/v1/ai-studio/ebook/chapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: ebook.title,
          topic: topic.trim() || productTitle,
          targetAudience,
          chapterNumber: ch.number,
          totalChapters: ebook.chapters.length,
          chapterTitle: ch.title,
          chapterFocus: ch.focus || ch.title,
          minWordsPerChapter: targetWords,
          language,
          tone,
          existingContent: ch.content,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao expandir capítulo');

      const nextChapters = [...ebook.chapters];
      nextChapters[chIdx] = {
        ...ch,
        content: data.content || ch.content,
        wordCount: data.wordCount || currentWords,
      };
      setEbook({ ...ebook, chapters: nextChapters });
      setSuccess(`✨ Capítulo ${chapterNumber} expandido para ${(data.wordCount || currentWords).toLocaleString('pt-AO')} palavras!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao expandir capítulo.');
    } finally {
      setExpandingChapterNum(null);
    }
  }

  async function handleDuplicate(id: string) {
    await fetch(`/api/v1/ai-studio/projects/${id}`, { method: 'POST' });
    await loadProjects();
  }

  async function handleDelete(id: string) {
    if (!confirm('Eliminar este projeto do Whiteboard Studio?')) return;
    await fetch(`/api/v1/ai-studio/projects/${id}`, { method: 'DELETE' });
    await loadProjects();
  }

  if (mode === 'EBOOK') {
    const savedEbooks = projects.filter((p) => p.mode === 'EBOOK' && p.ebookContent);

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleGenerateEbook}
          className="p-6 rounded-2xl border-2 border-emerald-500/30 bg-white dark:bg-slate-900 space-y-5 shadow-sm print:hidden"
        >
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600">
              ⚡ 8 SUPERPODERES ATIVOS • MEMÓRIA ANTI-REPETIÇÃO • TABELAS &amp; CAIXAS • REVISOR IA • KIT 360°
            </span>
            <h2 className="text-xl font-black mt-0.5">📘 E-book &amp; Livro Digital Profissional Builder</h2>
            <p className="text-xs text-slate-500">
              Configure módulos/capítulos, mínimo de palavras (≥ 1.500), mercado local, capa de livro e notas próprias. A IA escreve cada capítulo em profundidade com tabelas comparativas, caixas visuais, revisão editorial e Kit de Vendas 360°.
            </p>
            {inferTopicDefaults(topic || title || productTitle).category === 'CULINARIA' && (
              <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] font-bold text-amber-900 dark:text-amber-300">
                🍽️ Modo Livro de 50+ Receitas Ativo: {ebookChaptersCount} capítulos ×{' '}
                {Math.min(8, Math.max(5, Math.ceil(54 / Math.max(1, ebookChaptersCount))))} receitas ={' '}
                <strong>
                  {ebookChaptersCount *
                    Math.min(8, Math.max(5, Math.ceil(54 / Math.max(1, ebookChaptersCount))))}{' '}
                  receitas completas
                </strong>{' '}
                (Pequenos-Almoços + Bebidas • Almoços + Bebidas • Jantares + Bebidas • Sobremesas &amp; Bebidas Típicas).
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Título do E-book / Livro *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Tema Central *</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Nome do Autor / Produtor (Capa)</label>
              <input
                type="text"
                value={ebookAuthorName}
                onChange={(e) => setEbookAuthorName(e.target.value)}
                placeholder="Ex: Moisés de Matos"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Nº de Módulos / Capítulos (1–15)
              </label>
              <input
                type="number"
                min={1}
                max={15}
                value={ebookChaptersCount}
                onChange={(e) =>
                  setEbookChaptersCount(Math.min(15, Math.max(1, Number(e.target.value) || 5)))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Mínimo de Palavras / Capítulo (≥ 1.500)
              </label>
              <input
                type="number"
                min={1500}
                max={5000}
                step={250}
                value={ebookMinWords}
                onChange={(e) =>
                  setEbookMinWords(Math.min(5000, Math.max(1500, Number(e.target.value) || 1500)))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Mercado Local (Realidade &amp; Moeda)</label>
              <select
                value={marketPreset}
                onChange={(e) => setMarketPreset(e.target.value as MarketPreset)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
              >
                <option value="ANGOLA_AOA">🇦🇴 Angola (Kz • Realidade Local)</option>
                <option value="PORTUGAL_EUR">🇵🇹 Portugal / Europa (EUR €)</option>
                <option value="BRASIL_BRL">🇧🇷 Brasil (BRL R$)</option>
                <option value="GLOBAL_USD">🌍 Internacional / Global (USD $)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Tema da Capa do Livro (PDF)</label>
              <select
                value={coverTheme}
                onChange={(e) => setCoverTheme(e.target.value as 'ORANGE' | 'INDIGO' | 'EMERALD' | 'SLATE')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
              >
                <option value="ORANGE">🔥 Laranja Executivo HOT-M</option>
                <option value="INDIGO">💎 Índigo Premium</option>
                <option value="EMERALD">🌿 Esmeralda Finanças</option>
                <option value="SLATE">🖤 Preto Editorial Minimal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Público-Alvo</label>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Idioma</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
              >
                <option value="pt-AO">🇦🇴 Português (Angola)</option>
                <option value="pt-PT">🇵🇹 Português (Europeu)</option>
                <option value="en">🇬🇧 English</option>
                <option value="fr">🇫🇷 Français</option>
                <option value="es">🇪🇸 Español</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Tom Editorial</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
              >
                <option value="Didático, técnico e prático">Didático, Técnico &amp; Prático</option>
                <option value="Profissional e Executivo">Profissional &amp; Executivo</option>
                <option value="Académico e Aprofundado">Académico &amp; Aprofundado</option>
                <option value="Conversacional e Motivacional">Conversacional &amp; Motivacional</option>
              </select>
            </div>
          </div>

          {/* Superpower 2: Cérebro do Produtor */}
          <div>
            <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-500">
                🧠 Cérebro do Produtor (Opcional — cole notas, método próprio ou carregue um documento .txt/.md)
              </label>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-100 transition">
                📄 {knowledgeDocName ? `Carregado: ${knowledgeDocName}` : 'Carregar Notas / Apostila (.txt / .md)'}
                <input
                  type="file"
                  accept=".txt,.md,.csv"
                  onChange={handleKnowledgeUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={3}
              value={producerKnowledge}
              onChange={(e) => setProducerKnowledge(e.target.value)}
              placeholder="Cole aqui frameworks seus, casos de clientes reais, termos da sua metodologia ou anotações para a IA escrever com a sua voz e conhecimento exclusivo..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-xs"
            />
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <button
              type="submit"
              disabled={isGenerating}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-black shadow-lg transition disabled:opacity-50"
            >
              {isGenerating
                ? '📘 A redigir livro capítulo a capítulo...'
                : `📘 Gerar E-book (${ebookChaptersCount} Capítulos • ≥ ${(ebookChaptersCount * ebookMinWords).toLocaleString('pt-AO')} palavras)`}
            </button>
            <span className="text-[11px] text-slate-500">
              Auto-salvamento no Supabase + Memória Anti-Repetição + Tabelas &amp; Caixas Visuais.
            </span>
          </div>

          {ebookProgress && (
            <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              ⏳ {ebookProgress}
            </div>
          )}
        </form>

        {error && <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm print:hidden">⚠️ {error}</div>}
        {success && <div className="p-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm print:hidden">{success}</div>}

        {/* Editorial Book Reader + PDF + 360° Kit */}
        {ebook && (
          <EbookEditorialReader
            productId={productId}
            ebook={ebook}
            minWordsPerChapter={ebookMinWords}
            isGenerating={isGenerating}
            expandingChapterNum={expandingChapterNum}
            reviewingChapterNum={reviewingChapterNum}
            isSavingEbook={isSavingEbook}
            isPublishingAsset={isPublishingAsset}
            publishedAssetPath={publishedAssetPath}
            savedProjectId={savedEbookProjectId}
            isGeneratingKit={isGeneratingKit}
            isApplyingSalesPage={isApplyingSalesPage}
            appliedSalesPageSlug={appliedSalesPageSlug}
            marketingKit={marketingKit}
            onExpandChapter={handleExpandEbookChapter}
            onReviewChapter={handleReviewEbookChapter}
            onRegenerateChapter={async (chapterNumber) => {
              if (!ebook) return;
              const target = ebook.chapters.find((c) => c.number === chapterNumber);
              if (!target) return;
              setExpandingChapterNum(chapterNumber);
              setError(null);
              try {
                const res = await fetch('/api/v1/ai-studio/ebook/chapter', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    bookTitle: ebook.title,
                    topic: topic.trim() || productTitle,
                    targetAudience,
                    chapterNumber: target.number,
                    totalChapters: ebook.chapters.length,
                    chapterTitle: target.title,
                    chapterFocus: target.focus || target.title,
                    minWordsPerChapter: Math.max(1500, Number(ebookMinWords) || 1500),
                    language,
                    tone,
                    marketPreset,
                    producerKnowledge: producerKnowledge.trim() || undefined,
                  }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Erro ao reescrever capítulo');
                const nextChapters = ebook.chapters.map((c) =>
                  c.number === chapterNumber
                    ? {
                        ...c,
                        content: data.content || c.content,
                        keyTakeaways:
                          Array.isArray(data.keyTakeaways) && data.keyTakeaways.length > 0
                            ? data.keyTakeaways
                            : c.keyTakeaways,
                        wordCount: data.wordCount || c.wordCount,
                      }
                    : c
                );
                const updatedBook = { ...ebook, chapters: nextChapters };
                setEbook(updatedBook);
                await saveEbookToSupabase(updatedBook, savedEbookProjectId);
                setSuccess(`🔄 Capítulo ${chapterNumber} reescrito e guardado com sucesso!`);
              } catch (err: unknown) {
                setError(err instanceof Error ? err.message : 'Erro ao reescrever capítulo');
              } finally {
                setExpandingChapterNum(null);
              }
            }}
            onUpdateChapterContent={handleUpdateChapterContent}
            onUpdateChapterImage={(chapterNumber, newImageUrl) => {
              if (!ebook) return;
              const nextChapters = ebook.chapters.map((c) =>
                c.number === chapterNumber ? { ...c, imageUrl: newImageUrl } : c
              );
              setEbook({ ...ebook, chapters: nextChapters });
            }}
            onSaveEbook={() => {
              if (ebook) void saveEbookToSupabase(ebook, savedEbookProjectId);
            }}
            onPublishAssetToProduct={handlePublishEbookAssetToProduct}
            onGenerateMarketingKit={handleGenerateMarketing360Kit}
            onApplyKitToSalesPage={handleApplyKitToSalesPage}
          />
        )}

        {/* Saved E-books Dashboard (Superpower 7) */}
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 print:hidden">
          <h3 className="font-bold text-base">📚 Meus E-books Guardados ({savedEbooks.length})</h3>
          {savedEbooks.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhum E-book guardado ainda. Gere o seu primeiro livro digital acima — ele fica salvo automaticamente no Supabase para editar e exportar quando quiser!
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedEbooks.map((proj) => {
                const bk = proj.ebookContent!;
                const words = bk.chapters.reduce(
                  (acc, c) => acc + (c.wordCount || c.content.trim().split(/\s+/).filter(Boolean).length),
                  0
                );
                return (
                  <div
                    key={proj.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm line-clamp-1">{bk.title}</div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {bk.chapters.length} capítulos &bull; {words.toLocaleString('pt-AO')} palavras &bull;{' '}
                        {new Date(proj.updatedAt).toLocaleDateString('pt-AO')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEbook(bk);
                          setSavedEbookProjectId(proj.id);
                          setMarketingKit(null);
                          setSuccess(`📘 E-book "${bk.title}" carregado do Supabase.`);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        📖 Abrir / Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(proj.id)}
                        className="px-3 py-1.5 rounded-lg text-red-500 text-xs font-semibold ml-auto"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 text-red-700 text-sm">⚠️ {error}</div>}
      {success && <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 text-emerald-700 text-sm">{success}</div>}

      {/* Active 4-Panel Visual Editor */}
      {activeEditor ? (
        <WhiteboardVisualEditor
          initialProject={activeEditor}
          onClose={() => {
            setActiveEditor(null);
            void loadProjects();
          }}
        />
      ) : (
        <>
          {/* Creation Wizard */}
          <form
            onSubmit={handleCreateWhiteboardProject}
            className="p-6 rounded-2xl border-2 border-orange-500/30 bg-white dark:bg-slate-900 shadow-sm space-y-5"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-orange-600">
                  ⭐ DESTAQUE • Custo Zero de APIs Externas
                </span>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  ✏️ Novo Projeto Whiteboard &amp; Cartoon Animation
                </h2>
                <p className="text-xs text-slate-500">
                  Transforme qualquer tema ou texto num vídeo animado com personagens cartoon, 4 estilos visuais, legendas .SRT e exportação HD.
                </p>
              </div>
            </div>

            {/* Passo 1: Tipo de Produção */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setProjectType('SINGLE_VIDEO')}
                className={`p-3.5 rounded-xl border-2 text-left transition ${
                  projectType === 'SINGLE_VIDEO'
                    ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-sm">🎬 Vídeo Individual</div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Uma aula animada, vídeo explicativo, anúncio ou Reels/TikTok.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setProjectType('FULL_COURSE')}
                className={`p-3.5 rounded-xl border-2 text-left transition ${
                  projectType === 'FULL_COURSE'
                    ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-sm">🎓 Curso Completo (Várias Aulas)</div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sequência estruturada com múltiplas aulas prontas para editar e publicar no LMS.
                </p>
              </button>
            </div>

            {/* Passo 2: Identidade Pedagógica */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Nome do Projeto *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Aula 1 — Como Vender no Multicaixa Express"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Tema / Assunto *</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Público-Alvo</label>
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-bold text-slate-500 mb-1">Objetivo Educativo</label>
                <input
                  type="text"
                  value={learningObjective}
                  onChange={(e) => setLearningObjective(e.target.value)}
                  placeholder="O que o aluno vai aprender ou conseguir fazer?"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Nível de Conhecimento</label>
                <select
                  value={knowledgeLevel}
                  onChange={(e) => setKnowledgeLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                >
                  <option value="Iniciante (Do Zero)">Iniciante (Do Zero)</option>
                  <option value="Intermédio">Intermédio</option>
                  <option value="Avançado / Especialista">Avançado / Especialista</option>
                  <option value="Iniciante ao Avançado">Todos os Níveis (Iniciante ao Avançado)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Tom da Comunicação</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                >
                  <option value="Didático, claro e motivacional">Didático, Claro &amp; Motivacional</option>
                  <option value="Didático, técnico e prático">Didático, Técnico &amp; Prático</option>
                  <option value="Conversacional e Motivacional">Conversacional &amp; Motivacional</option>
                  <option value="Profissional e Executivo">Profissional &amp; Executivo</option>
                  <option value="Profissional e Corporativo">Profissional &amp; Corporativo</option>
                  <option value="Descontraído e Conversacional">Descontraído &amp; Conversacional</option>
                  <option value="Académico e Técnico">Académico &amp; Técnico</option>
                  <option value="Persuasivo (Vendas / Marketing)">Persuasivo (Vendas &amp; Marketing)</option>
                </select>
              </div>
            </div>

            {/* Passo 3: Texto Base ou Carregar Documento */}
            <div>
              <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-500">
                  Texto Base / Roteiro / Documento (Opcional — se deixar vazio a Groq IA escreve do zero)
                </label>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-[11px] font-bold hover:bg-orange-100 transition">
                  📄 {uploadedDocName ? `Carregado: ${uploadedDocName}` : 'Carregar Documento (.txt / .md)'}
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.srt"
                    onChange={handleDocumentUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                rows={3}
                value={scriptInput}
                onChange={(e) => setScriptInput(e.target.value)}
                placeholder="Cole aqui um texto, resumo ou roteiro existente, carregue um documento acima ou deixe em branco para a IA criar automaticamente..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-xs"
              />
            </div>

            {/* Passo 4: Duração, Aulas e Narração */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {projectType === 'FULL_COURSE' && (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Número de Aulas</label>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    value={lessonCount}
                    onChange={(e) => setLessonCount(Math.min(12, Math.max(2, Number(e.target.value) || 5)))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  {projectType === 'FULL_COURSE' ? 'Duração de Cada Aula' : 'Duração Pretendida'}
                </label>
                <select
                  value={targetDurationMinutes}
                  onChange={(e) => setTargetDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value={0.5}>30 segundos (Curto / Reels)</option>
                  <option value={1}>1 minuto (Pílula / Resumo)</option>
                  <option value={2}>2 a 3 minutos (Aula Padrão)</option>
                  <option value={5}>5 minutos (Aula Completa)</option>
                  <option value={10}>10 minutos (Masterclass)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Tipo de Narração</label>
                <select
                  value={voiceType}
                  onChange={(e) => setVoiceType(e.target.value as 'AUTO' | 'MALE' | 'FEMALE' | 'NONE')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="AUTO">🎙️ Voz Automática (Narrador IA)</option>
                  <option value="MALE">👨 Voz Masculina</option>
                  <option value="FEMALE">👩 Voz Feminina</option>
                  <option value="NONE">🔇 Sem Narração (Apenas Legendas)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Idioma</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="pt-AO">🇦🇴 Português (Angola)</option>
                  <option value="pt-PT">🇵🇹 Português (Europeu)</option>
                  <option value="en">🇬🇧 English</option>
                  <option value="fr">🇫🇷 Français</option>
                  <option value="es">🇪🇸 Español</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Orientação / Formato</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="16:9">16:9 (Horizontal • Curso/YouTube)</option>
                  <option value="9:16">9:16 (Vertical • Reels/TikTok)</option>
                  <option value="1:1">1:1 (Quadrado • Instagram)</option>
                </select>
              </div>
            </div>

            {/* Passo 5: Estilo Visual & Personagem Cartoon */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Estilo Visual</label>
                <select
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value as VisualStyle)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="COLORFUL_PREMIUM">🎨 Colorful Premium (Padrão Recomendado)</option>
                  <option value="CLASSIC_WHITEBOARD">✏️ Classic Whiteboard (Mão a Desenhar)</option>
                  <option value="CARTOON_ANIMATION">🎭 Cartoon Animation (Personagens &amp; Expressões)</option>
                  <option value="HYBRID_WHITEBOARD">⚡ Hybrid Whiteboard (Motion + Infográficos)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Personagem Cartoon Principal</label>
                <select
                  value={character}
                  onChange={(e) => setCharacter(e.target.value as CartoonCharacter)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="professor">👔 Prof. Mateus (Educador)</option>
                  <option value="empresaria">💼 Dra. Beatriz (Negócios / Finanças)</option>
                  <option value="estudante">🎓 João (Estudante / Jovem)</option>
                  <option value="tecnico">💻 Eng. Wilson (Tecnologia / TI)</option>
                  <option value="medica">🩺 Dra. Ana (Saúde / Ciência)</option>
                  <option value="none">Sem personagem (Apenas ilustrações)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isGenerating}
              className="px-7 py-3.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white font-black text-sm shadow-lg transition disabled:opacity-50"
            >
              {isGenerating
                ? '✨ Gerando Cenas e Abrindo Editor Visual...'
                : '✏️ Criar Projeto & Abrir Editor Visual'}
            </button>
          </form>

          {/* Saved Projects Dashboard */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h3 className="font-bold text-base">📁 Meus Projetos Guardados ({projects.length})</h3>
            {isLoadingProjects ? (
              <p className="text-xs text-slate-500">Carregando projetos...</p>
            ) : projects.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum projeto salvo ainda. Crie o seu primeiro Whiteboard acima — ele fica guardado automaticamente com Autosave!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {projects.map((proj) => (
                  <div
                    key={proj.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm line-clamp-1">{proj.title}</span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                          {proj.aspectRatio}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {proj.scenes.length} cenas &bull; Estilo: {proj.visualStyle.replace('_', ' ')} &bull; Atualizado em{' '}
                        {new Date(proj.updatedAt).toLocaleDateString('pt-AO')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveEditor({
                            id: proj.id,
                            title: proj.title,
                            visualStyle: proj.visualStyle,
                            aspectRatio: proj.aspectRatio,
                            language: proj.language,
                            presenterName: 'HOT-M Academy',
                            scenes: proj.scenes,
                          })
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
                      >
                        ✏️ Abrir Editor
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(proj.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                      >
                        Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(proj.id)}
                        className="px-3 py-1.5 rounded-lg text-red-500 text-xs font-semibold ml-auto"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
