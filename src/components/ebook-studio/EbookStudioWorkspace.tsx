'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Sparkles,
  FileUp,
  PenTool,
  Layers,
  Palette,
  Download,
  Undo2,
  Redo2,
  Save,
  Sun,
  Moon,
  GripVertical,
  Copy,
  Trash2,
  Plus,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  FileText,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Clock,
  Youtube,
} from 'lucide-react';
import type { WhiteboardProjectRecord } from '@/modules/ai-studio/whiteboard-project-service';
import {
  WHITEBOARD_ASPECT_RATIO_OPTIONS,
  type WhiteboardAspectRatio,
  type WhiteboardProjectV2,
} from '@/modules/whiteboard-studio/types';

const WhiteboardStudio2Workspace = dynamic(
  () => import('@/components/whiteboard-studio/WhiteboardStudio2Workspace'),
  { ssr: false }
);

const EbookTrailerStudio = dynamic(
  () => import('@/components/ebook-studio/EbookTrailerStudio'),
  { ssr: false }
);
import type { MarketPreset, Marketing360Kit } from '@/modules/ai-studio/whiteboard-service';
import { inferTopicDefaults } from '@/modules/ai-studio/topic-defaults';
import {
  countDocumentWords,
  countSectionWords,
  type EditorialCreationMode,
  type EditorialDocumentV2,
  type EditorialSectionType,
  type EditorialThemeId,
  type MarginPreset,
  type PageSize,
} from '@/modules/ebook-studio/types';
import { EDITORIAL_THEME_LIST, getEditorialTheme } from '@/modules/ebook-studio/themes';
import {
  createBlankEditorialDocument,
  isEditorialDocumentV2,
  legacyEbookToEditorialV2,
  markdownToEditorialBlocks,
  nextEditorialId,
} from '@/modules/ebook-studio/adapter';
import {
  addSection,
  applyThemeToDocument,
  deleteSection,
  duplicateSection,
  estimatePageCount,
  importPlainTextToEditorialV2,
  OPTIONAL_SECTION_PRESETS,
  reorderSections,
  toggleSectionEnabled,
} from '@/modules/ebook-studio/document-operations';
import { ensureEditorialFrontAndBackMatter } from '@/modules/ebook-studio/front-matter';
import { useEditorialHistory } from '@/modules/ebook-studio/useEditorialHistory';
import { renderDiagramSvg } from '@/modules/ebook-studio/block-operations';
import {
  composeEditorialVisualsForDocument,
  type EditorialIdeationResult,
} from '@/modules/ebook-studio/visual-composer';
import { renderChartSvgString } from '@/modules/ai-studio/ebook-visuals';
import EditorialVisualEditor from './EditorialVisualEditor';
import CoverStudioPanel from './CoverStudioPanel';
import EbookPresentationSuite from './EbookPresentationSuite';
import AiImageGeneratorBar from '@/components/ai-studio/AiImageGeneratorBar';
import BrandDnaKitPanel from '@/components/ai-studio/BrandDnaKitPanel';
import YouTubeStudioPanel from './YouTubeStudioPanel';

interface EbookStudioWorkspaceProps {
  productId: string;
  productTitle: string;
}

type StudioStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const STUDIO_STEPS: Array<{ id: StudioStep; short: string; label: string }> = [
  { id: 1, short: 'Modo', label: '1. Escolher como criar' },
  { id: 2, short: 'Conceito', label: '2. Tema & Público' },
  { id: 3, short: 'Estrutura', label: '3. Índice & Secções' },
  { id: 4, short: 'Conteúdo', label: '4. Desenvolver' },
  { id: 5, short: 'Design', label: '5. Estilo Editorial' },
  { id: 6, short: 'Editor', label: '6. Editar Visualmente' },
  { id: 7, short: 'Prévia', label: '7. Pré-visualizar' },
  { id: 8, short: 'Exportar', label: '8. Exportar & Publicar' },
];

export default function EbookStudioWorkspace({
  productId,
  productTitle,
}: EbookStudioWorkspaceProps) {
  const [step, setStep] = useState<StudioStep>(1);
  const [studioDark, setStudioDark] = useState(false);

  // Saved projects in Supabase
  const [savedProjects, setSavedProjects] = useState<WhiteboardProjectRecord[]>([]);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);

  // Creation brief state (preserved across steps)
  const [creationMode, setCreationMode] = useState<EditorialCreationMode>('AI');
  const [briefTitle, setBriefTitle] = useState(productTitle || '');
  const [briefTopic, setBriefTopic] = useState(productTitle || '');
  const [briefObjective, setBriefObjective] = useState(
    'Entregar um guia prático, profundo e aplicável com resultados reais'
  );
  const [briefAudience, setBriefAudience] = useState(
    () => inferTopicDefaults(productTitle).targetAudience
  );
  const [briefAuthor, setBriefAuthor] = useState('HOT-M Academy');
  const [briefLanguage, setBriefLanguage] = useState<'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es'>('pt-AO');
  const [briefTone, setBriefTone] = useState(() => inferTopicDefaults(productTitle).tone);
  const [briefChaptersCount, setBriefChaptersCount] = useState<number>(() =>
    inferTopicDefaults(productTitle).category === 'CULINARIA' ? 10 : 5
  );
  const [briefMinWords, setBriefMinWords] = useState<number>(1500);
  const [marketPreset, setMarketPreset] = useState<MarketPreset>('ANGOLA_AOA');
  const [producerNotes, setProducerNotes] = useState('');
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [isIdeating, setIsIdeating] = useState(false);
  const [ideation, setIdeation] = useState<EditorialIdeationResult | null>(null);

  // Active editor section & drag state
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Async operations feedback
  const [isGenerating, setIsGenerating] = useState(false);
  const [regeneratingSectionId, setRegeneratingSectionId] = useState<string | null>(null);
  const [openRegenMenuId, setOpenRegenMenuId] = useState<string | null>(null);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [isPublishingAsset, setIsPublishingAsset] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'epub' | 'docx' | null>(null);
  const [publishedAssetPath, setPublishedAssetPath] = useState<string | null>(null);
  const [publishedInfo, setPublishedInfo] = useState<{
    productId: string;
    isPublished: boolean;
    needsPrice: boolean;
    createdNewProduct?: boolean;
    productSlug?: string;
    productTitle?: string;
  } | null>(null);
  const [isGeneratingKit, setIsGeneratingKit] = useState(false);
  const [whiteboardAspect, setWhiteboardAspect] = useState<WhiteboardAspectRatio>('16:9');
  const [isGeneratingWhiteboard, setIsGeneratingWhiteboard] = useState(false);
  const [ebookWhiteboardProject, setEbookWhiteboardProject] = useState<WhiteboardProjectV2 | null>(null);
  const [marketingKit, setMarketingKit] = useState<Marketing360Kit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const persistDocument = useCallback(
    async (documentToSave: EditorialDocumentV2, existingId: string | null) => {
      const payload = {
        productId,
        title: documentToSave.title.slice(0, 175),
        mode: 'EBOOK',
        visualStyle: 'COLORFUL_PREMIUM',
        aspectRatio: '16:9',
        language: documentToSave.language,
        topic: (documentToSave.topic || documentToSave.title).slice(0, 235),
        targetAudience: documentToSave.targetAudience || undefined,
        scenes: [],
        ebookContent: documentToSave as unknown as Record<string, unknown>,
      };

      if (existingId) {
        const res = await fetch(`/api/v1/ai-studio/projects/${existingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: payload.title,
            language: payload.language,
            ebookContent: payload.ebookContent,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha ao atualizar eBook');
        return existingId;
      }

      const res = await fetch('/api/v1/ai-studio/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao guardar eBook');
      const newId = data.project?.id ? String(data.project.id) : null;
      if (newId) setSavedProjectId(newId);
      return newId;
    },
    [productId]
  );

  const {
    doc,
    loadDocument,
    updateDoc,
    undo,
    redo,
    canUndo,
    canRedo,
    hasUnsavedChanges,
    isAutosaving,
    lastSavedAt,
    markSaved,
  } = useEditorialHistory({
    initialDoc: null,
    onAutosave: async (currentDoc) => {
      if (!savedProjectId) return;
      await persistDocument(currentDoc, savedProjectId);
    },
  });

  const loadSavedProjects = useCallback(async () => {
    setIsLoadingProjects(true);
    try {
      const res = await fetch(`/api/v1/ai-studio/projects?productId=${encodeURIComponent(productId)}`);
      const data = await res.json();
      if (res.ok) {
        const list = (data.projects || []) as WhiteboardProjectRecord[];
        setSavedProjects(list.filter((p) => p.mode === 'EBOOK' && p.ebookContent));
      }
    } catch {
      // ignore if offline
    } finally {
      setIsLoadingProjects(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadSavedProjects();
  }, [loadSavedProjects]);

  useEffect(() => {
    if (productTitle) {
      setBriefTitle((prev) => prev || productTitle);
      setBriefTopic((prev) => prev || productTitle);
    }
  }, [productTitle]);

  const activeTheme = useMemo(() => getEditorialTheme(doc?.themeId), [doc?.themeId]);
  const totalWords = useMemo(() => (doc ? countDocumentWords(doc) : 0), [doc]);
  const estimatedPages = useMemo(() => (doc ? estimatePageCount(doc) : 0), [doc]);
  const activeSection = useMemo(() => {
    if (!doc || doc.sections.length === 0) return null;
    return doc.sections.find((s) => s.id === activeSectionId) || doc.sections[0] || null;
  }, [doc, activeSectionId]);

  function handleSelectMode(mode: EditorialCreationMode) {
    setCreationMode(mode);
    setError(null);
    setSuccess(null);

    if (mode === 'MANUAL') {
      const blank = createBlankEditorialDocument({
        title: briefTitle || productTitle || 'Novo eBook Editorial',
        authorName: briefAuthor,
        topic: briefTopic || productTitle,
        targetAudience: briefAudience,
        creationMode: 'MANUAL',
      });
      loadDocument(blank);
      setSavedProjectId(null);
      setActiveSectionId(blank.sections[3]?.id || blank.sections[0]?.id || null);
      setStep(3);
      return;
    }

    setStep(2);
  }

  function handleOpenSavedProject(proj: WhiteboardProjectRecord) {
    if (!proj.ebookContent) return;
    const loaded: EditorialDocumentV2 = isEditorialDocumentV2(proj.ebookContent)
      ? proj.ebookContent
      : legacyEbookToEditorialV2(proj.ebookContent, {
          topic: proj.topic || proj.title,
          targetAudience: proj.targetAudience || undefined,
          language: (proj.language as 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es') || 'pt-AO',
        });

    loadDocument(loaded);
    setSavedProjectId(proj.id);
    setBriefTitle(loaded.title);
    setBriefTopic(loaded.topic || loaded.title);
    setBriefAuthor(loaded.authorName);
    setActiveSectionId(loaded.sections[0]?.id || null);
    setError(null);
    setSuccess(`📘 "${loaded.title}" carregado no Estúdio Editorial.`);
    setStep(6);
  }

  async function handleIdeateConcept() {
    const queryTopic = briefTopic.trim() || briefTitle.trim() || productTitle;
    if (!queryTopic) return;
    setIsIdeating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/v1/ai-studio/ebook/ideate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: queryTopic,
          targetAudience: briefAudience.trim() || undefined,
          tone: briefTone,
          language: briefLanguage,
          chaptersCount: briefChaptersCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar sugestões editoriais');
      const result = data.ideation as EditorialIdeationResult;
      setIdeation(result);
      if (result.refinedObjective) setBriefObjective(result.refinedObjective);
      if (result.refinedAudience) setBriefAudience(result.refinedAudience);
      setSuccess(
        `✨ Conceito desenvolvido! Escolha um dos 3 títulos propostos abaixo (estilo recomendado: ${
          getEditorialTheme(result.recommendedThemeId).name
        }).`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro na ideação editorial.');
    } finally {
      setIsIdeating(false);
    }
  }

  async function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);
    setImportedFileName(file.name);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
      const text = await file.text();
      const rawDoc = importPlainTextToEditorialV2({
        filename: file.name,
        text,
        authorName: briefAuthor,
        themeId: doc?.themeId || 'MODERN_EDITORIAL',
      });
      const { document: composed } = composeEditorialVisualsForDocument(rawDoc);
      loadDocument(composed);
      setSavedProjectId(null);
      setBriefTitle(composed.title);
      setBriefTopic(composed.topic);
      setActiveSectionId(composed.sections[0]?.id || null);
      setSuccess(
        `📄 "${file.name}" importado em ${composed.sections.length} secções com composição visual automática.`
      );
      setStep(3);
      return;
    }

    if (ext === 'docx' || ext === 'pdf') {
      setIsGenerating(true);
      setProgressMessage(`📄 A extrair texto e estrutura editorial de ${file.name}...`);
      try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('authorName', briefAuthor);
        if (doc?.themeId) formData.append('themeId', doc.themeId);

        const res = await fetch('/api/v1/ai-studio/ebook/import', {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao importar documento');

        const { document: composed } = composeEditorialVisualsForDocument(
          data.document as EditorialDocumentV2
        );
        loadDocument(composed);
        setSavedProjectId(null);
        setBriefTitle(composed.title);
        setBriefTopic(composed.topic);
        setActiveSectionId(composed.sections[0]?.id || null);
        setSuccess(
          `📄 ${data.detectedFormat} "${file.name}" importado (${data.extractedChars.toLocaleString('pt-AO')} caracteres → ${composed.sections.length} secções editáveis)!`
        );
        setStep(3);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erro ao processar ficheiro importado.');
      } finally {
        setProgressMessage(null);
        setIsGenerating(false);
      }
      return;
    }

    setError(`Formato .${ext.toUpperCase()} não suportado. Utilize DOCX, PDF, MD ou TXT.`);
  }

  function handleRunVisualComposition() {
    if (!doc) return;
    const { document: enriched, report } = composeEditorialVisualsForDocument(doc);
    updateDoc(() => enriched);
    setSuccess(
      `🎨 Composição Visual aplicada: ${report.diagramsAdded} diagramas contextuais, ${report.calloutsAdded} sínteses, ${report.caseStudiesOrExercisesAdded} exercícios e ${report.deduplicatedImages} imagens deduplicadas.`
    );
  }

  async function handleGenerateOutlineWithAi() {
    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    setProgressMessage('A desenhar o conceito, índice estruturado e arquitetura editorial...');

    try {
      const res = await fetch('/api/v1/ai-studio/ebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: briefTitle.trim() || productTitle,
          topic: briefTopic.trim() || briefTitle.trim() || productTitle,
          targetAudience: briefAudience.trim() || undefined,
          authorName: briefAuthor.trim() || 'HOT-M Academy',
          marketPreset,
          coverTheme: 'ORANGE',
          producerKnowledge: producerNotes.trim() || undefined,
          chaptersCount: briefChaptersCount,
          minWordsPerChapter: Math.max(500, briefMinWords),
          language: briefLanguage,
          tone: briefTone,
          outlineOnly: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar estrutura do eBook');

      const v2 = legacyEbookToEditorialV2(data.ebook, {
        topic: briefTopic.trim() || briefTitle.trim(),
        targetAudience: briefAudience.trim(),
        language: briefLanguage,
        tone: briefTone,
        themeId: doc?.themeId || 'MODERN_EDITORIAL',
      });
      v2.objective = briefObjective;
      loadDocument(v2);
      setSavedProjectId(null);
      setActiveSectionId(v2.sections[0]?.id || null);
      setSuccess(
        `✨ Estrutura gerada com ${v2.sections.length} secções! Reorganize, adicione ou remova secções antes de escrever o conteúdo.`
      );
      setStep(3);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar estrutura com IA.');
    } finally {
      setProgressMessage(null);
      setIsGenerating(false);
    }
  }

  async function handleGenerateChaptersContent() {
    if (!doc) return;
    const chapters = doc.sections.filter((s) => s.enabled && s.type === 'CHAPTER');
    if (chapters.length === 0) {
      setError('Adicione pelo menos 1 capítulo na Etapa 3 (Estrutura) antes de gerar conteúdo.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setSuccess(null);
    let workingDoc = { ...doc, sections: [...doc.sections] };
    const memoryLog: string[] = [];
    const failedChapters: number[] = [];

    try {
      for (let i = 0; i < chapters.length; i++) {
        const ch = chapters[i]!;
        const chNumber = ch.number || i + 1;

        if (i > 0) {
          setProgressMessage(`⏳ Pausa inteligente (4s) antes do Capítulo ${chNumber} de ${chapters.length}...`);
          await new Promise((resolve) => setTimeout(resolve, 4000));
        }

        let chData: { content?: string; keyTakeaways?: string[] } | null = null;
        let lastErr = '';

        const makeChapterKey = () =>
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `chap_${chNumber}_${crypto.randomUUID()}`
            : `chap_${chNumber}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        let chapterIdempotencyKey = makeChapterKey();

        for (let attempt = 1; attempt <= 3; attempt++) {
          setProgressMessage(
            `✍️ A redigir Capítulo ${chNumber}/${chapters.length}: "${ch.title}"${
              attempt > 1 ? ` (tentativa ${attempt}/3)` : ''
            }...`
          );
          try {
            const res = await fetch('/api/v1/ai-studio/ebook/chapter', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Idempotency-Key': chapterIdempotencyKey,
              },
              body: JSON.stringify({
                bookTitle: workingDoc.title,
                topic: workingDoc.topic || workingDoc.title,
                targetAudience: workingDoc.targetAudience || briefAudience,
                chapterNumber: chNumber,
                totalChapters: chapters.length,
                chapterTitle: ch.title,
                chapterFocus: ch.focus || ch.title,
                minWordsPerChapter: Math.max(500, briefMinWords),
                language: workingDoc.language,
                tone: workingDoc.tone,
                marketPreset,
                previousChaptersSummary: memoryLog.join('\n'),
                producerKnowledge: producerNotes.trim() || undefined,
              }),
            });
            const parsed = await res.json().catch(() => ({}));
            if (parsed?.creditsCompensated === true) {
              chapterIdempotencyKey = makeChapterKey();
            }
            if (res.ok && parsed?.content) {
              chData = parsed;
              break;
            }
            lastErr = parsed?.error || `HTTP ${res.status}`;
            if (res.status === 402) break;
            if (attempt < 3) {
              const waitSec = res.status === 503 || res.status === 429 ? 15 : 5;
              setProgressMessage(`⏳ A aguardar ${waitSec}s para renovar cota da IA (Cap. ${chNumber})...`);
              await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
            }
          } catch (e: unknown) {
            lastErr = e instanceof Error ? e.message : 'Erro de rede';
          }
        }

        if (chData?.content) {
          const parsedBlocks = markdownToEditorialBlocks(chData.content);
          const preservedMedia = ch.blocks.filter((b) => b.type === 'image' || b.type === 'chart');
          workingDoc = {
            ...workingDoc,
            sections: workingDoc.sections.map((s) =>
              s.id === ch.id
                ? {
                    ...s,
                    blocks: [...preservedMedia, ...parsedBlocks],
                    keyTakeaways:
                      Array.isArray(chData?.keyTakeaways) && chData.keyTakeaways.length > 0
                        ? chData.keyTakeaways
                        : s.keyTakeaways,
                  }
                : s
            ),
            updatedAt: new Date().toISOString(),
          };
          memoryLog.push(`Cap. ${chNumber} (${ch.title}): ${(chData.keyTakeaways || []).join('; ')}`);
        } else {
          failedChapters.push(chNumber);
          workingDoc = {
            ...workingDoc,
            sections: workingDoc.sections.map((s) =>
              s.id === ch.id
                ? {
                    ...s,
                    blocks: [
                      ...s.blocks,
                      {
                        id: nextEditorialId('call'),
                        type: 'callout',
                        tone: 'warning',
                        title: `Capítulo ${chNumber} pendente`,
                        text: `Falha temporária (${lastErr}). Pode gerar novamente ou editar manualmente na Etapa 6.`,
                      },
                    ],
                  }
                : s
            ),
          };
        }

        loadDocument(workingDoc);
      }

      const newId = await persistDocument(workingDoc, savedProjectId);
      if (newId) setSavedProjectId(newId);
      markSaved('Geração IA concluída');
      await loadSavedProjects();

      if (failedChapters.length > 0) {
        setError(`Capítulos ${failedChapters.join(', ')} tiveram limite temporário da IA. Clique em "🔄 Regenerar" no capítulo ou em "Regenerar Pendentes".`);
      } else {
        setSuccess(
          `✅ Conteúdo completo redigido e guardado! Avance para a Etapa 5 (Estilo Editorial) para escolher o visual.`
        );
      }
    } finally {
      setProgressMessage(null);
      setIsGenerating(false);
    }
  }

  async function handleRegenerateSingleChapter(
    sectionId: string,
    opts?: {
      multiplier?: 1 | 2 | 3 | 4 | 5;
      directive?: string;
      modeLabel?: string;
    }
  ) {
    if (!doc || isGenerating || regeneratingSectionId) return;
    setOpenRegenMenuId(null);
    const chapters = doc.sections.filter((s) => s.enabled && s.type === 'CHAPTER');
    const targetIdx = chapters.findIndex((c) => c.id === sectionId);
    const target = doc.sections.find((s) => s.id === sectionId);
    if (!target) return;

    const multiplier = opts?.multiplier ?? 1;
    const currentWc = countSectionWords(target);
    const baseWords = Math.max(1500, currentWc >= 600 ? currentWc : briefMinWords);
    const targetWords = Math.min(12000, Math.round(baseWords * multiplier));
    const modeLabel = opts?.modeLabel || (multiplier > 1 ? `${multiplier}x mais palavras` : 'Padrão');

    const existingPlainText = target.blocks
      .map((b) => {
        if ('text' in b && typeof b.text === 'string') return b.text;
        if ('items' in b && Array.isArray(b.items)) return b.items.join('\n');
        return '';
      })
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 40000);

    const regenerationDirective = [
      multiplier > 1
        ? `EXPANSÃO OBRIGATÓRIA (${multiplier}x): Escreva um capítulo profundamente expandido com pelo menos ${targetWords.toLocaleString('pt-AO')} palavras, desenvolvendo novos subcapítulos, argumentos detalhados, nuances práticas e aprofundamento técnico sem repetir frases.`
        : 'REESCRITA EDITORIAL PREMIUM: Melhore a clareza, profundidade, fluidez narrativa e estrutura deste capítulo.',
      opts?.directive || '',
    ]
      .filter(Boolean)
      .join(' ');

    const chNumber = target.number || (targetIdx >= 0 ? targetIdx + 1 : 1);
    const totalChapters = Math.max(1, chapters.length);
    const previousSummary = chapters
      .slice(0, Math.max(0, targetIdx))
      .map((c, idx) => `Cap. ${c.number || idx + 1} (${c.title}): ${(c.keyTakeaways || []).join('; ')}`)
      .join('\n');

    setRegeneratingSectionId(sectionId);
    setError(null);
    setSuccess(null);

    const makeKey = () =>
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `regen_chap_${chNumber}_${multiplier}x_${crypto.randomUUID()}`
        : `regen_chap_${chNumber}_${multiplier}x_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    let idempotencyKey = makeKey();
    let chData: { content?: string; keyTakeaways?: string[] } | null = null;
    let lastErr = '';

    try {
      for (let attempt = 1; attempt <= 2; attempt++) {
        setProgressMessage(
          `🔄 A regenerar "${target.title}" [${modeLabel} • ~${targetWords.toLocaleString('pt-AO')} pal.]${attempt > 1 ? ` (tentativa ${attempt}/2)` : ''}...`
        );
        try {
          const res = await fetch('/api/v1/ai-studio/ebook/chapter', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Idempotency-Key': idempotencyKey,
            },
            body: JSON.stringify({
              bookTitle: doc.title,
              topic: doc.topic || doc.title,
              targetAudience: doc.targetAudience || briefAudience,
              chapterNumber: chNumber,
              totalChapters,
              chapterTitle: target.title,
              chapterFocus: target.focus || target.title,
              minWordsPerChapter: targetWords,
              language: doc.language,
              tone: doc.tone,
              marketPreset,
              previousChaptersSummary: previousSummary,
              producerKnowledge: producerNotes.trim() || undefined,
              regenerationDirective,
              existingContent: multiplier > 1 && existingPlainText.length > 100 ? existingPlainText : undefined,
            }),
          });
          const parsed = await res.json().catch(() => ({}));
          if (parsed?.creditsCompensated === true) {
            idempotencyKey = makeKey();
          }
          if (res.ok && parsed?.content) {
            chData = parsed;
            break;
          }
          lastErr = parsed?.error || `HTTP ${res.status}`;
          if (res.status === 402) break;
          if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 6000));
          }
        } catch (e: unknown) {
          lastErr = e instanceof Error ? e.message : 'Erro de rede';
        }
      }

      if (!chData?.content) {
        setError(`Não foi possível regenerar "${target.title}" agora (${lastErr}). Tente novamente em alguns segundos.`);
        return;
      }

      const parsedBlocks = markdownToEditorialBlocks(chData.content);
      const preservedMedia = target.blocks.filter((b) => b.type === 'image' || b.type === 'chart');
      const updatedDoc: EditorialDocumentV2 = {
        ...doc,
        sections: doc.sections.map((s) =>
          s.id === sectionId
            ? {
                ...s,
                blocks: [...preservedMedia, ...parsedBlocks],
                keyTakeaways:
                  Array.isArray(chData?.keyTakeaways) && chData.keyTakeaways.length > 0
                    ? chData.keyTakeaways
                    : s.keyTakeaways,
              }
            : s
        ),
        updatedAt: new Date().toISOString(),
      };

      loadDocument(updatedDoc);
      const newId = await persistDocument(updatedDoc, savedProjectId);
      if (newId) setSavedProjectId(newId);
      markSaved(`Capítulo "${target.title}" regenerado (${modeLabel})`);
      await loadSavedProjects();
      setSuccess(`✅ Capítulo "${target.title}" regenerado [${modeLabel}] e salvo com sucesso!`);
    } finally {
      setProgressMessage(null);
      setRegeneratingSectionId(null);
    }
  }

  function renderRegenerateDropdown(sectionId: string, buttonText = '🔄 Regenerar ▾', primary = false) {
    const isOpen = openRegenMenuId === sectionId;
    const isBusy = isGenerating || Boolean(regeneratingSectionId);
    const isThisBusy = regeneratingSectionId === sectionId;

    return (
      <div className="relative">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => setOpenRegenMenuId(isOpen ? null : sectionId)}
          title="Escolher opções de regeneração (2x, 3x, 4x, 5x palavras e melhorias)"
          className={
            primary
              ? 'px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold disabled:opacity-50 transition'
              : 'px-2.5 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-800 hover:bg-orange-100 text-orange-700 dark:text-orange-300 text-xs font-bold disabled:opacity-50 transition'
          }
        >
          {isThisBusy ? '⏳ A regenerar...' : buttonText}
        </button>

        {isOpen && !isBusy && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setOpenRegenMenuId(null)}
              aria-hidden="true"
            />
            <div className="absolute right-0 mt-1.5 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-2.5 z-50 space-y-2 text-left text-xs">
              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 px-2 mb-1">
                  📏 Expandir Volume de Palavras
                </p>
                <div className="grid grid-cols-5 gap-1">
                  {([1, 2, 3, 4, 5] as const).map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() =>
                        void handleRegenerateSingleChapter(sectionId, {
                          multiplier: mult,
                          modeLabel: mult === 1 ? '1x Padrão' : `${mult}x Mais Palavras`,
                        })
                      }
                      className={`py-1.5 rounded-lg font-black text-center transition ${
                        mult >= 3
                          ? 'bg-orange-600 hover:bg-orange-700 text-white'
                          : 'bg-orange-50 dark:bg-orange-950/50 hover:bg-orange-100 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800'
                      }`}
                    >
                      {mult}x
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 px-1 mt-1">
                  2x (~3.000 pal.) • 3x (~4.500) • 4x (~6.000) • 5x (~7.500+)
                </p>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400 px-2 mb-1">
                  ✨ Melhorias Editoriais PRO
                </p>
                {[
                  {
                    label: '📖 + Exemplos Práticos (Angola/CPLP)',
                    multiplier: 2 as const,
                    directive:
                      'Inclua múltiplos exemplos reais, casos práticos do mercado de Angola e CPLP (valores em Kwanzas quando aplicável) e estudos de caso detalhados.',
                  },
                  {
                    label: '✅ + Exercícios, Checklist & Plano de Ação',
                    multiplier: 2 as const,
                    directive:
                      'Adicione exercícios práticos passo a passo, um checklist acionável em lista e um plano de implementação de 7 dias no final do capítulo.',
                  },
                  {
                    label: '📊 + Tabelas Comparativas & Quadros-Resumo',
                    multiplier: 2 as const,
                    directive:
                      'Inclua tabelas comparativas em Markdown, quadros de prós/contras, métricas-chave e caixas de destaque editorial.',
                  },
                  {
                    label: '🔥 Tom Mais Persuasivo & Storytelling',
                    multiplier: 2 as const,
                    directive:
                      'Reescreva com storytelling envolvente, ganchos emocionais fortes, metáforas memoráveis e ritmo de bestseller internacional.',
                  },
                  {
                    label: '🎓 Tom Mais Académico & Técnico',
                    multiplier: 2 as const,
                    directive:
                      'Eleve o rigor técnico e conceptual, aprofunde frameworks, definições precisas e análise estruturada de nível universitário/executivo.',
                  },
                  {
                    label: '💎 Reescrever com Mais Clareza & Fluidez',
                    multiplier: 1 as const,
                    directive:
                      'Reescreva eliminando repetições, melhorando a fluidez de leitura, transições suaves e clareza didática exemplar.',
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      void handleRegenerateSingleChapter(sectionId, {
                        multiplier: item.multiplier,
                        directive: item.directive,
                        modeLabel: item.label,
                      })
                    }
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 transition"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  function handleClearSectionBlocks(sectionId: string) {
    if (!doc) return;
    updateDoc((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, blocks: [] } : s)),
      updatedAt: new Date().toISOString(),
    }));
    setSuccess('🧹 Conteúdo da secção limpo. Pode escrever do zero ou clicar em "🔄 Regenerar".');
  }

  async function handleSaveManual() {
    if (!doc) return;
    setIsSavingManual(true);
    setError(null);
    try {
      const id = await persistDocument(doc, savedProjectId);
      if (id) setSavedProjectId(id);
      markSaved('Guardado manualmente');
      await loadSavedProjects();
      setSuccess('💾 eBook guardado no Supabase com sucesso.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar eBook.');
    } finally {
      setIsSavingManual(false);
    }
  }

  async function handleExportBinary(format: 'pdf' | 'epub' | 'docx') {
    if (!doc) return;
    setExportingFormat(format);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/v1/ai-studio/ebook/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format, document: doc }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Falha ao exportar ${format.toUpperCase()}`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = doc.title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 60);
      a.href = url;
      a.download = `${safeName || 'ebook_hotm'}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      const pageHeader = res.headers.get('X-HOTM-Page-Count');
      setSuccess(
        format === 'pdf'
          ? `📄 PDF Editorial Profissional baixado${pageHeader ? ` (${pageHeader} páginas)` : ''}!`
          : `✅ Ficheiro .${format.toUpperCase()} exportado com sucesso!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Erro ao exportar ${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  }

  async function handlePublishToProduct(createNewProduct = false) {
    if (!doc) return;
    setIsPublishingAsset(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/ai-studio/ebook/publish-asset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          document: doc,
          publishToMarketplace: true,
          createNewProduct,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao publicar entrega');
      setPublishedAssetPath(data.assetPath || 'vinculado');
      setPublishedInfo({
        productId: String(data.productId || productId),
        isPublished: Boolean(data.isPublished),
        needsPrice: Boolean(data.needsPrice),
        createdNewProduct: Boolean(data.createdNewProduct),
        productSlug: data.productSlug ? String(data.productSlug) : undefined,
        productTitle: data.productTitle ? String(data.productTitle) : undefined,
      });
      setSuccess(
        data.message ||
          '🚀 PDF Editorial publicado no bucket privado e vinculado à entrega automática do produto!'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar eBook.');
    } finally {
      setIsPublishingAsset(false);
    }
  }

  async function handleCreateWhiteboardFromEbook() {
    if (!doc || isGeneratingWhiteboard) return;
    setIsGeneratingWhiteboard(true);
    setError(null);
    setSuccess(null);
    try {
      const chapters = doc.sections.filter(
        (s) => s.enabled && (s.type === 'CHAPTER' || s.type === 'INTRODUCTION' || s.type === 'CONCLUSION')
      );
      const summaryLines = chapters.slice(0, 8).map((sec, idx) => {
        const firstPara = sec.blocks.find((b) => b.type === 'paragraph');
        const snippet =
          firstPara && firstPara.type === 'paragraph' ? firstPara.text.slice(0, 260) : '';
        const takeaways =
          sec.keyTakeaways && sec.keyTakeaways.length > 0
            ? ` Pontos-chave: ${sec.keyTakeaways.slice(0, 2).join('; ')}.`
            : '';
        return `Cena ${idx + 1} — ${sec.title}: ${snippet}${takeaways}`.trim();
      });

      const sourceText = [
        `E-book: ${doc.title}`,
        doc.subtitle ? `Subtítulo: ${doc.subtitle}` : '',
        doc.objective ? `Objetivo: ${doc.objective}` : '',
        ...summaryLines,
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 3800);

      const res = await fetch('/api/v1/ai-studio/whiteboard/v2/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creationMode: 'TEXT',
          title: `Vídeo: ${doc.title}`.slice(0, 120),
          topic: (doc.subtitle || doc.topic || doc.title).slice(0, 220),
          sourceText,
          styleId: 'COLOR_ACCENTS',
          targetDurationMinutes:
            whiteboardAspect === '9:16' || whiteboardAspect === '4:5' || whiteboardAspect === '1:1'
              ? 1
              : 2,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao criar vídeo Whiteboard 2.0 a partir do eBook.');

      const generated: WhiteboardProjectV2 = {
        ...(data.project as WhiteboardProjectV2),
        aspectRatio: whiteboardAspect,
      };
      setEbookWhiteboardProject(generated);
      setSuccess(
        `🎬 Vídeo Whiteboard 2.0 (${whiteboardAspect}) gerado a partir do seu eBook com ${generated.scenes.length} cenas animadas!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar vídeo Whiteboard 2.0.');
    } finally {
      setIsGeneratingWhiteboard(false);
    }
  }

  async function handleGenerateMarketingKit() {
    if (!doc) return;
    setIsGeneratingKit(true);
    setError(null);
    try {
      const summary = doc.sections
        .filter((s) => s.enabled && s.type === 'CHAPTER')
        .map((s, idx) => `Cap. ${s.number || idx + 1}: ${s.title}`)
        .join('\n');
      const res = await fetch('/api/v1/ai-studio/marketing-360', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: doc.title,
          topic: doc.topic || doc.title,
          targetAudience: doc.targetAudience || briefAudience,
          chaptersSummary: summary,
          marketPreset,
          language: doc.language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar Kit 360°');
      setMarketingKit(data.kit);
      setSuccess('🚀 Kit de Vendas 360° gerado!');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar Kit 360°.');
    } finally {
      setIsGeneratingKit(false);
    }
  }

  const shellClass = studioDark
    ? 'bg-slate-950 text-slate-100 border-slate-800'
    : 'bg-slate-50/70 text-slate-900 border-slate-200';
  const cardClass = studioDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900';

  return (
    <div className={`rounded-3xl border shadow-sm transition-colors overflow-hidden ${shellClass}`}>
      {/* Studio Top Bar */}
      <header
        className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 print:hidden ${
          studioDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white/95 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-orange-600">
                HOT-M Editorial Studio
              </span>
              {doc && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {activeTheme.name}
                </span>
              )}
            </div>
            <h2 className="text-sm sm:text-base font-extrabold truncate">
              {doc ? doc.title : 'Novo Projeto Editorial'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {doc && (
            <>
              <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 mr-1">
                <span>{totalWords.toLocaleString('pt-AO')} pal.</span>
                <span>•</span>
                <span>~{estimatedPages} págs.</span>
              </div>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  isAutosaving
                    ? 'bg-indigo-50 text-indigo-700'
                    : hasUnsavedChanges
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                <Clock className="w-3 h-3" />
                {isAutosaving
                  ? 'A guardar...'
                  : hasUnsavedChanges
                  ? 'Alterações não guardadas'
                  : lastSavedAt
                  ? 'Guardado'
                  : 'Pronto'}
              </span>

              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={undo}
                  disabled={!canUndo}
                  title="Desfazer (Ctrl+Z)"
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={!canRedo}
                  title="Refazer (Ctrl+Y)"
                  className="p-2 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveManual}
                disabled={isSavingManual}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {isSavingManual ? 'A guardar...' : 'Guardar'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setStudioDark((prev) => !prev)}
            title="Alternar tema claro/escuro do Estúdio"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {studioDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>
        </div>
      </header>

      {/* 8-Step Fluid Navigation Rail */}
      <nav
        aria-label="Etapas do Estúdio Editorial"
        className={`px-4 py-2.5 border-b overflow-x-auto scrollbar-none print:hidden ${
          studioDark ? 'bg-slate-900/50 border-slate-800' : 'bg-white/60 border-slate-200/80'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-max">
          {STUDIO_STEPS.map((item) => {
            const isActive = step === item.id;
            const requiresDoc = item.id >= 3 && !doc;
            return (
              <button
                key={item.id}
                type="button"
                disabled={requiresDoc}
                onClick={() => setStep(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-orange-600 text-white shadow-sm'
                    : requiresDoc
                    ? 'opacity-40 cursor-not-allowed text-slate-400'
                    : studioDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-700'
                  }`}
                >
                  {item.id}
                </span>
                <span>{item.short}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Alerts & Progress */}
      <div className="px-6 pt-4 space-y-2.5 print:hidden">
        {progressMessage && (
          <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-200 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>{progressMessage}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}
      </div>

      {/* Main Stage */}
      <main className="p-6 space-y-6">
        {/* ETAPA 1 — ESCOLHER COMO CRIAR */}
        {step === 1 && (
          <div className="max-w-5xl mx-auto space-y-8 py-2">
            <div className="text-center space-y-2 max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-[11px] font-black uppercase tracking-wider">
                Estúdio Editorial Inteligente
              </span>
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight">
                Como deseja criar o seu próximo eBook?
              </h3>
              <p className="text-sm text-slate-500">
                Escolha o ponto de partida. Pode regressar a qualquer etapa sem perder o seu trabalho.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => handleSelectMode('AI')}
                className={`group p-5 rounded-2xl border-2 text-left transition hover:border-orange-500 hover:shadow-md ${cardClass}`}
              >
                <div className="w-11 h-11 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h4 className="font-black text-base">Criar com Inteligência Artificial</h4>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Descreva o tema e o público. A IA propõe o conceito, cria o índice editável, redige capítulos profundos e sugere elementos visuais.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 mt-4">
                  Começar com IA <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode('YOUTUBE')}
                className={`group p-5 rounded-2xl border-2 text-left transition hover:border-rose-500 hover:shadow-md ${cardClass}`}
              >
                <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                  <Youtube className="w-5 h-5" />
                </div>
                <h4 className="font-black text-base">YouTube to eBook AI</h4>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  <strong>Modo 1 (100% Original):</strong> recolhe só a ideia para criar obra nova. <strong>Modo 2:</strong> converte os seus vídeos autorizados.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 mt-4">
                  Escolher modo YouTube <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode('IMPORT')}
                className={`group p-5 rounded-2xl border-2 text-left transition hover:border-indigo-500 hover:shadow-md ${cardClass}`}
              >
                <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                  <FileUp className="w-5 h-5" />
                </div>
                <h4 className="font-black text-base">Criar a partir de um Documento</h4>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Importe os seus textos, apostilas ou manuscritos (.DOCX, .PDF, .MD, .TXT) e transforme-os num eBook diagramado e pronto a publicar.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 mt-4">
                  Importar ficheiro <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode('MANUAL')}
                className={`group p-5 rounded-2xl border-2 text-left transition hover:border-emerald-500 hover:shadow-md ${cardClass}`}
              >
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4 group-hover:scale-105 transition">
                  <PenTool className="w-5 h-5" />
                </div>
                <h4 className="font-black text-base">Criar Manualmente</h4>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Comece com uma estrutura editorial limpa (capa, ficha técnica, capítulos, conclusão) e escreva livremente com total controlo visual.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 mt-4">
                  Abrir livro em branco <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>

            {/* Saved eBooks Library */}
            <div className={`p-5 rounded-2xl border space-y-3 ${cardClass}`}>
              <div className="flex items-center justify-between">
                <h4 className="font-black text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4 text-orange-600" />
                  Os Meus eBooks Guardados ({savedProjects.length})
                </h4>
                {isLoadingProjects && <span className="text-xs text-slate-400">A carregar...</span>}
              </div>

              {savedProjects.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Ainda não tem eBooks guardados neste produto. Escolha um dos 3 modos acima para começar.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {savedProjects.map((proj) => {
                    const isV2 = isEditorialDocumentV2(proj.ebookContent);
                    return (
                      <div
                        key={proj.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {isV2 ? 'Estúdio v2' : 'Clássico v1'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(proj.updatedAt).toLocaleDateString('pt-AO')}
                            </span>
                          </div>
                          <div className="font-bold text-sm mt-2 line-clamp-2">{proj.title}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenSavedProject(proj)}
                          className="w-full py-2 rounded-xl bg-slate-900 hover:bg-orange-600 text-white text-xs font-bold transition"
                        >
                          Abrir no Estúdio
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ETAPA 2 — DEFINIR TEMA, OBJETIVO E PÚBLICO (OU IMPORTAR) */}
        {step === 2 && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-xl font-black">
                  {creationMode === 'IMPORT'
                    ? 'Importar Documento para o Estúdio'
                    : creationMode === 'YOUTUBE'
                    ? 'YouTube to eBook AI — Escolha o Modo de Criação'
                    : 'Definir Conceito, Objetivo e Público'}
                </h3>
                <p className="text-xs text-slate-500">
                  {creationMode === 'IMPORT'
                    ? 'Carregue o seu ficheiro para estruturar automaticamente os capítulos.'
                    : creationMode === 'YOUTUBE'
                    ? 'Modo 1: o vídeo inspira uma nova obra 100% original. Modo 2: o vídeo autorizado fornece o conteúdo organizado.'
                    : 'Quanto mais claro for o conceito, mais profundo e coerente será o eBook.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Trocar modo
              </button>
            </div>

            {creationMode === 'YOUTUBE' ? (
              <YouTubeStudioPanel
                defaultAuthorName={briefAuthor}
                language={briefLanguage}
                studioDark={studioDark}
                onApproveOriginalDocument={(approvedDoc) => {
                  loadDocument(approvedDoc);
                  setSavedProjectId(null);
                  setBriefTitle(approvedDoc.title);
                  setBriefTopic(approvedDoc.topic);
                  setBriefObjective(approvedDoc.objective);
                  setBriefAudience(approvedDoc.targetAudience);
                  setProducerNotes('');
                  setActiveSectionId(approvedDoc.sections[0]?.id || null);
                  setSuccess(
                    `✅ Conceito e índice original aprovados! Clique em "Redigir Capítulos com IA" abaixo para escrever o eBook 100% do zero.`
                  );
                  setStep(4);
                }}
                onConvertedDocumentReady={(convertedDoc) => {
                  const { document: composed } = composeEditorialVisualsForDocument(convertedDoc);
                  loadDocument(composed);
                  setSavedProjectId(null);
                  setBriefTitle(composed.title);
                  setBriefTopic(composed.topic);
                  setActiveSectionId(composed.sections[0]?.id || null);
                  setSuccess(
                    `🎬 Conteúdo autorizado organizado em ${composed.sections.length} secções com referências temporais! Escolha agora o Estilo Editorial.`
                  );
                  setStep(5);
                }}
              />
            ) : creationMode === 'IMPORT' ? (
              <div className={`p-8 rounded-2xl border-2 border-dashed space-y-4 text-center ${cardClass}`}>
                <FileUp className="w-10 h-10 text-indigo-500 mx-auto" />
                <div>
                  <h4 className="font-bold text-sm">
                    {importedFileName ? `Selecionado: ${importedFileName}` : 'Arraste ou escolha o seu documento'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Suporta <strong>.DOCX</strong>, <strong>.PDF</strong>, <strong>.MD</strong> e <strong>.TXT</strong> (até 15 MB) com deteção automática de capítulos e preservação de conteúdo.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition">
                  <FileUp className="w-4 h-4" />
                  Selecionar Ficheiro
                  <input
                    type="file"
                    accept=".txt,.md,.markdown,.docx,.pdf"
                    onChange={handleFileImport}
                    className="hidden"
                  />
                </label>
              </div>
            ) : (
              <div className={`p-6 rounded-2xl border space-y-4 ${cardClass}`}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Título do eBook *</label>
                    <input
                      type="text"
                      value={briefTitle}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBriefTitle(val);
                        if (val.trim() === '') {
                          setBriefTopic('');
                          setBriefObjective('');
                          setBriefAudience('');
                          setProducerNotes('');
                          setIdeation(null);
                          setImportedFileName(null);
                        }
                      }}
                      placeholder="Ex: Guia Completo de Finanças Pessoais em Angola"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Tema Central *</label>
                    <input
                      type="text"
                      value={briefTopic}
                      onChange={(e) => setBriefTopic(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Objetivo Editorial</label>
                    <input
                      type="text"
                      value={briefObjective}
                      onChange={(e) => setBriefObjective(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Público-Alvo</label>
                    <input
                      type="text"
                      value={briefAudience}
                      onChange={(e) => setBriefAudience(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Tom Editorial</label>
                    <select
                      value={briefTone}
                      onChange={(e) => setBriefTone(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                    >
                      <option value="Didático, técnico e prático">Didático, Técnico &amp; Prático</option>
                      <option value="Executivo e consultivo">Executivo &amp; Consultivo</option>
                      <option value="Académico rigoroso">Académico Rigoroso</option>
                      <option value="Inspirador e narrativo">Inspirador &amp; Narrativo</option>
                      <option value="Persuasivo e orientado a vendas">Persuasivo &amp; Conversão</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Autor</label>
                    <input
                      type="text"
                      value={briefAuthor}
                      onChange={(e) => setBriefAuthor(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Capítulos (1–20)</label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setBriefChaptersCount((v) => Math.max(1, v - 1))}
                        className="w-7 h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        data-no-clear="true"
                        value={briefChaptersCount}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n) && n >= 1) setBriefChaptersCount(Math.min(20, Math.round(n)));
                        }}
                        className="w-full text-center rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-2 text-xs font-black"
                      />
                      <button
                        type="button"
                        onClick={() => setBriefChaptersCount((v) => Math.min(20, v + 1))}
                        className="w-7 h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Palavras/Cap. (500–12k)</label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setBriefMinWords((v) => Math.max(500, v - 250))}
                        className="w-7 h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={500}
                        max={12000}
                        step={250}
                        data-no-clear="true"
                        value={briefMinWords}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n) && n >= 0) setBriefMinWords(Math.min(12000, Math.round(n)));
                        }}
                        onBlur={() => setBriefMinWords((v) => Math.min(12000, Math.max(500, v || 1000)))}
                        className="w-full text-center rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-2 text-xs font-black"
                      />
                      <button
                        type="button"
                        onClick={() => setBriefMinWords((v) => Math.min(12000, v + 250))}
                        className="w-7 h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-black text-xs hover:border-orange-500"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Idioma</label>
                    <select
                      value={briefLanguage}
                      onChange={(e) => setBriefLanguage(e.target.value as typeof briefLanguage)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
                    >
                      <option value="pt-AO">Português (Angola)</option>
                      <option value="pt-PT">Português (Portugal)</option>
                      <option value="en">English</option>
                      <option value="fr">Français</option>
                      <option value="es">Español</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Mercado</label>
                    <select
                      value={marketPreset}
                      onChange={(e) => setMarketPreset(e.target.value as MarketPreset)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-bold"
                    >
                      <option value="ANGOLA_AOA">Angola (Kz)</option>
                      <option value="PORTUGAL_EUR">Portugal (€)</option>
                      <option value="BRASIL_BRL">Brasil (R$)</option>
                      <option value="GLOBAL_USD">Global (USD)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Notas do Autor / Metodologia Própria (Opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={producerNotes}
                    onChange={(e) => setProducerNotes(e.target.value)}
                    placeholder="Cole ideias próprias, casos reais ou diretrizes para a IA escrever com a sua identidade..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-xs"
                  />
                </div>

                {ideation && (
                  <div className="p-4 rounded-2xl bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-900 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[11px] font-black uppercase text-orange-700">
                        ✨ Sugestões Editoriais (Clique num título para aplicar)
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Estilo sugerido: <strong>{getEditorialTheme(ideation.recommendedThemeId).name}</strong>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {ideation.titles.map((t, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setBriefTitle(t.title);
                            setSuccess(`✓ Título aplicado: "${t.title}"`);
                          }}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-orange-200 dark:border-slate-700 hover:border-orange-500 text-left transition space-y-1"
                        >
                          <span className="text-[10px] font-black uppercase text-orange-600">{t.angle}</span>
                          <div className="font-bold text-xs leading-snug">{t.title}</div>
                          <p className="text-[11px] text-slate-500 line-clamp-2">{t.subtitle}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2 flex-wrap">
                  <button
                    type="button"
                    disabled={isIdeating || isGenerating}
                    onClick={handleIdeateConcept}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-bold transition disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {isIdeating ? 'A criar conceito...' : 'Sugerir Títulos & Público com IA'}
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleGenerateOutlineWithAi}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {isGenerating ? 'A gerar índice...' : 'Gerar Estrutura Editorial (Etapa 3)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ETAPA 3 — ESTRUTURA DO EBOOK (ÍNDICE EDITÁVEL + DRAG-AND-DROP) */}
        {step === 3 && doc && (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black">Estrutura &amp; Índice do eBook</h3>
                  <p className="text-xs text-slate-500">
                    Arraste para reordenar, edite títulos inline, duplique ou desative secções opcionais.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      updateDoc((prev) => ensureEditorialFrontAndBackMatter(prev));
                      setSuccess(
                        '✅ Página de Rosto, Direitos Autorais e Sobre o Autor preenchidos com conteúdo editorial completo!'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 transition"
                    title="Gera ou atualiza automaticamente Página de Rosto, Ficha de Direitos Autorais e Sobre o Autor"
                  >
                    ✨ Preencher Rosto, Direitos &amp; Autor
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDoc((prev) => addSection(prev, 'CHAPTER'))}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-orange-600 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Novo Capítulo
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {doc.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        updateDoc((prev) => reorderSections(prev, dragIndex, idx));
                      }
                      setDragIndex(null);
                    }}
                    className={`p-3.5 rounded-2xl border flex items-center gap-3 transition ${cardClass} ${
                      !sec.enabled ? 'opacity-50' : ''
                    }`}
                  >
                    <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                    <input
                      type="checkbox"
                      checked={sec.enabled}
                      onChange={() => updateDoc((prev) => toggleSectionEnabled(prev, sec.id))}
                      className="rounded border-slate-300"
                    />
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-black uppercase text-slate-600 dark:text-slate-300 shrink-0">
                      {sec.type === 'CHAPTER' ? `Cap. ${sec.number || idx + 1}` : sec.type}
                    </span>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDoc((prev) => ({
                          ...prev,
                          sections: prev.sections.map((s) =>
                            s.id === sec.id ? { ...s, title: val } : s
                          ),
                        }));
                      }}
                      className="flex-1 bg-transparent text-sm font-bold focus:outline-none focus:ring-1 focus:ring-orange-400 rounded px-1.5 py-0.5"
                    />
                    <span className="text-[11px] text-slate-400 hidden sm:inline">
                      {countSectionWords(sec)} pal.
                    </span>
                    <button
                      type="button"
                      onClick={() => updateDoc((prev) => duplicateSection(prev, sec.id))}
                      title="Duplicar secção"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDoc((prev) => deleteSection(prev, sec.id))}
                      title="Eliminar secção"
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <aside className={`p-5 rounded-2xl border space-y-3 h-fit ${cardClass}`}>
              <h4 className="font-black text-sm flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-orange-600" />
                Elementos Editoriais Opcionais
              </h4>
              <p className="text-xs text-slate-500">
                Adicione elementos de livro profissional conforme o tipo da sua publicação:
              </p>
              <div className="space-y-1.5">
                {OPTIONAL_SECTION_PRESETS.filter((p) => p.type !== 'CHAPTER').map((preset) => (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() => updateDoc((prev) => addSection(prev, preset.type as EditorialSectionType))}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-orange-400 text-left transition flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold">{preset.label}</div>
                      <div className="text-[10px] text-slate-500">{preset.description}</div>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="w-full mt-3 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                Avançar para Conteúdo <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </aside>
          </div>
        )}

        {/* ETAPA 4 — DESENVOLVER O CONTEÚDO */}
        {step === 4 && doc && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className={`p-6 rounded-2xl border flex flex-wrap items-center justify-between gap-4 ${cardClass}`}>
              <div>
                <h3 className="text-lg font-black">Desenvolvimento do Conteúdo</h3>
                <p className="text-xs text-slate-500">
                  Redija todos os capítulos automaticamente com a IA ou avance diretamente para o Editor Visual.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleGenerateChaptersContent}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {isGenerating ? 'A redigir capítulos...' : 'Redigir Capítulos com IA'}
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleRunVisualComposition}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  <Palette className="w-3.5 h-3.5" /> Compor Visuais Inteligentes
                </button>
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
                >
                  Escolher Design <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {doc.sections
                .filter((s) => s.enabled)
                .map((sec) => {
                  const wc = countSectionWords(sec);
                  return (
                    <div key={sec.id} className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${cardClass}`}>
                      <div className="min-w-0">
                        <span className="text-[10px] font-black uppercase text-orange-600">{sec.type}</span>
                        <h4 className="font-bold text-sm truncate">{sec.title}</h4>
                        <p className="text-[11px] text-slate-500">
                          {sec.blocks.length} blocos • {wc.toLocaleString('pt-AO')} palavras
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {sec.type === 'CHAPTER' && renderRegenerateDropdown(sec.id, '🔄 Regenerar ▾', false)}
                        {sec.blocks.length > 0 && (
                          <button
                            type="button"
                            disabled={isGenerating || Boolean(regeneratingSectionId)}
                            onClick={() => handleClearSectionBlocks(sec.id)}
                            title="Limpar todo o conteúdo desta secção"
                            className="px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 hover:bg-red-100 text-red-600 text-xs font-bold disabled:opacity-50"
                          >
                            🧹 Limpar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSectionId(sec.id);
                            setStep(6);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 text-xs font-bold"
                        >
                          Editar
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* ETAPA 5 — DESIGN EDITORIAL PREMIUM (10 ESTILOS) */}
        {step === 5 && doc && (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h3 className="text-xl font-black flex items-center gap-2">
                  <Palette className="w-5 h-5 text-orange-600" />
                  Sistema Editorial Premium — 10 Estilos Coesos
                </h3>
                <p className="text-xs text-slate-500">
                  Aplique um estilo inteiro com 1 clique: tipografia, paleta cromática, abertura de capítulos e ritmo de página.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(6)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition"
              >
                Abrir Editor Visual <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {EDITORIAL_THEME_LIST.map((theme) => {
                const selected = doc.themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => updateDoc((prev) => applyThemeToDocument(prev, theme.id as EditorialThemeId))}
                    className={`p-4 rounded-2xl border-2 text-left transition flex flex-col justify-between gap-3 ${
                      selected
                        ? 'border-orange-600 ring-2 ring-orange-500/20 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    } ${cardClass}`}
                  >
                    <div className="space-y-2.5">
                      {/* Mini visual specimen */}
                      <div
                        className="h-20 rounded-xl p-3 flex flex-col justify-between border"
                        style={{
                          backgroundColor: theme.palette.pageBg,
                          borderColor: theme.palette.border,
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[9px] font-black uppercase tracking-wider"
                            style={{ color: theme.palette.primary }}
                          >
                            {theme.chapterOpener.badgePrefix} 01
                          </span>
                          <div className="flex gap-1">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.palette.coverBg }} />
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.palette.primary }} />
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.palette.accent }} />
                          </div>
                        </div>
                        <div
                          className="text-sm leading-tight truncate"
                          style={{
                            fontFamily: theme.typography.headingFont,
                            fontWeight: theme.typography.headingWeight,
                            color: theme.palette.textPrimary,
                          }}
                        >
                          Aa Título Editorial
                        </div>
                      </div>

                      <div>
                        <div className="font-black text-xs">{theme.name}</div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{theme.tagline}</p>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold text-orange-600">
                      {selected ? '✓ Aplicado ao documento' : 'Aplicar tema'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Page Layout & Typography Quick Controls */}
            <div className={`p-5 rounded-2xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${cardClass}`}>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Formato de Página</label>
                <select
                  value={doc.layout.pageSize}
                  onChange={(e) =>
                    updateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, pageSize: e.target.value as PageSize },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="LETTER">US Letter (8.5 × 11&quot;)</option>
                  <option value="BOOK_6X9">Livro Editorial (6 × 9&quot;)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Margens</label>
                <select
                  value={doc.layout.margins}
                  onChange={(e) =>
                    updateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, margins: e.target.value as MarginPreset },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="compact">Compactas</option>
                  <option value="balanced">Equilibradas (Recomendado)</option>
                  <option value="generous">Generosas (Luxo)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Escala Tipográfica ({Math.round(doc.layout.fontScale * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.85}
                  max={1.2}
                  step={0.05}
                  value={doc.layout.fontScale}
                  onChange={(e) =>
                    updateDoc((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, fontScale: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-orange-600"
                />
              </div>
              <div className="flex flex-col justify-center gap-1.5 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={doc.layout.showHeader}
                    onChange={(e) =>
                      updateDoc((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, showHeader: e.target.checked },
                      }))
                    }
                  />
                  Cabeçalho corrente
                </label>
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={doc.layout.showPageNumbers}
                    onChange={(e) =>
                      updateDoc((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, showPageNumbers: e.target.checked },
                      }))
                    }
                  />
                  Números de página
                </label>
              </div>
            </div>

            {/* Independent Commercial Cover Studio (Phase 5) */}
            <CoverStudioPanel doc={doc} studioDark={studioDark} onUpdateDoc={updateDoc} />
          </div>
        )}

        {/* ETAPA 6 — EDITOR VISUAL PROFISSIONAL (FASE 3) */}
        {step === 6 && doc && (
          <div className="space-y-3">
            {activeSection && (() => {
              const enabledSections = doc.sections.filter((s) => s.enabled);
              const curIdx = enabledSections.findIndex((s) => s.id === activeSection.id);
              const prevSec = curIdx > 0 ? enabledSections[curIdx - 1] : null;
              const nextSec = curIdx >= 0 && curIdx < enabledSections.length - 1 ? enabledSections[curIdx + 1] : null;
              return (
                <div className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${cardClass}`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={!prevSec}
                      onClick={() => prevSec && setActiveSectionId(prevSec.id)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 disabled:opacity-40"
                    >
                      ← Anterior
                    </button>
                    <span className="text-xs font-black text-slate-700 dark:text-slate-200 px-1">
                      {activeSection.title} ({curIdx + 1}/{enabledSections.length})
                    </span>
                    <button
                      type="button"
                      disabled={!nextSec}
                      onClick={() => nextSec && setActiveSectionId(nextSec.id)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 disabled:opacity-40"
                    >
                      Seguinte →
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeSection.type === 'CHAPTER' &&
                      renderRegenerateDropdown(activeSection.id, '🔄 Regenerar Capítulo (2x–5x) ▾', true)}
                    <button
                      type="button"
                      disabled={isGenerating || Boolean(regeneratingSectionId) || activeSection.blocks.length === 0}
                      onClick={() => handleClearSectionBlocks(activeSection.id)}
                      className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 hover:bg-red-100 text-red-600 text-xs font-bold disabled:opacity-40"
                    >
                      🧹 Limpar Capítulo
                    </button>
                  </div>
                </div>
              );
            })()}
            <EditorialVisualEditor
              doc={doc}
              activeSectionId={activeSection?.id || null}
              studioDark={studioDark}
              onSelectSection={(id) => setActiveSectionId(id)}
              onUpdateDoc={updateDoc}
              onCreateSnapshot={(label) => {
                markSaved(label);
                setSuccess(`📌 Versão "${label}" registada no histórico.`);
              }}
              onOpenPreview={() => setStep(7)}
            />
          </div>
        )}

        {/* ETAPA 7 — PRÉ-VISUALIZAÇÃO & TODAS AS FORMAS DE APRESENTAÇÃO */}
        {step === 7 && doc && (
          <div className="max-w-5xl mx-auto space-y-6">
            <EbookPresentationSuite
              doc={doc}
              onExportFormat={(fmt) => void handleExportBinary(fmt)}
            />

            <div className="flex items-center justify-between flex-wrap gap-2 print:hidden">
              <div>
                <h3 className="text-lg font-black">Pré-visualização Editorial ({activeTheme.name})</h3>
                <p className="text-xs text-slate-500">
                  Formato {doc.layout.pageSize} • Margens {doc.layout.margins} • ~{estimatedPages} páginas estimadas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(8)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
              >
                Avançar para Exportação <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Cover Preview */}
            <article
              className="rounded-2xl overflow-hidden shadow-xl border"
              style={{
                backgroundColor: activeTheme.palette.pageBg,
                color: activeTheme.palette.textPrimary,
                borderColor: activeTheme.palette.border,
                fontFamily: activeTheme.typography.bodyFont,
              }}
            >
              <header
                className="p-10 sm:p-16 min-h-[420px] flex flex-col justify-between relative overflow-hidden"
                style={{
                  backgroundColor: activeTheme.palette.coverBg,
                  color: activeTheme.palette.coverText,
                }}
              >
                <div className="text-xs font-bold uppercase tracking-widest opacity-80">
                  {doc.cover.badgeText}
                </div>
                <div className="my-8 space-y-3">
                  <h1
                    className="text-3xl sm:text-5xl leading-tight"
                    style={{
                      fontFamily: activeTheme.typography.headingFont,
                      fontWeight: activeTheme.typography.headingWeight,
                    }}
                  >
                    {doc.cover.title}
                  </h1>
                  {doc.cover.subtitle && <p className="text-base opacity-85 max-w-2xl">{doc.cover.subtitle}</p>}
                </div>
                <div className="flex items-center justify-between text-xs border-t border-white/20 pt-4">
                  <span className="font-bold">{doc.cover.authorName}</span>
                  <span className="opacity-75">{doc.cover.publisherLabel}</span>
                </div>
              </header>

              {/* TOC */}
              <section className="p-8 sm:p-12 border-b" style={{ borderColor: activeTheme.palette.border }}>
                <h2
                  className="text-2xl mb-4"
                  style={{
                    fontFamily: activeTheme.typography.headingFont,
                    fontWeight: activeTheme.typography.headingWeight,
                  }}
                >
                  Índice
                </h2>
                <ol className="space-y-2 text-sm">
                  {doc.sections
                    .filter((s) => s.enabled)
                    .map((s, idx) => (
                      <li key={s.id} className="flex items-center justify-between border-b border-dotted pb-1.5" style={{ borderColor: activeTheme.palette.border }}>
                        <span className="font-semibold">
                          {idx + 1}. {s.title}
                        </span>
                        <span className="text-xs opacity-60">{countSectionWords(s)} pal.</span>
                      </li>
                    ))}
                </ol>
              </section>

              {/* Active Sections */}
              <div className="p-8 sm:p-12 space-y-12">
                {doc.sections
                  .filter((s) => s.enabled)
                  .map((sec, idx) => (
                    <section key={sec.id} className="space-y-4">
                      {doc.layout.showHeader && (
                        <div className="text-[10px] uppercase tracking-widest opacity-50 flex justify-between border-b pb-1" style={{ borderColor: activeTheme.palette.border }}>
                          <span>{doc.layout.headerText || doc.title}</span>
                          <span>{sec.title}</span>
                        </div>
                      )}
                      <h2
                        className="text-2xl"
                        style={{
                          fontFamily: activeTheme.typography.headingFont,
                          fontWeight: activeTheme.typography.headingWeight,
                          color: activeTheme.palette.primary,
                        }}
                      >
                        {sec.title}
                      </h2>
                      {sec.blocks.map((block) => {
                        const primary = doc.layout.customPrimaryColor || activeTheme.palette.primary;
                        const accent = doc.layout.customAccentColor || activeTheme.palette.accent;
                        const hFont = doc.layout.customHeadingFont || activeTheme.typography.headingFont;
                        if (block.type === 'heading') {
                          return (
                            <h3
                              key={block.id}
                              className="text-lg font-bold pt-2"
                              style={{ fontFamily: hFont, color: primary }}
                            >
                              {block.text}
                            </h3>
                          );
                        }
                        if (block.type === 'paragraph') {
                          return (
                            <p
                              key={block.id}
                              className="text-sm"
                              style={{
                                lineHeight: doc.layout.lineHeight,
                                textAlign: doc.layout.textAlign,
                              }}
                            >
                              {block.text}
                            </p>
                          );
                        }
                        if (block.type === 'quote') {
                          return (
                            <blockquote
                              key={block.id}
                              className="pl-4 py-2 border-l-4 italic text-base"
                              style={{ borderColor: accent, fontFamily: hFont }}
                            >
                              <p>&ldquo;{block.text}&rdquo;</p>
                              {block.attribution && (
                                <footer className="text-xs not-italic opacity-70 mt-1">— {block.attribution}</footer>
                              )}
                            </blockquote>
                          );
                        }
                        if (block.type === 'callout') {
                          return (
                            <div
                              key={block.id}
                              className="p-4 rounded-r-xl border-l-4 text-sm"
                              style={{
                                backgroundColor: activeTheme.palette.calloutBg,
                                borderColor: accent,
                              }}
                            >
                              {block.title && <strong className="block text-xs mb-1">{block.title}</strong>}
                              {block.text}
                            </div>
                          );
                        }
                        if (block.type === 'list') {
                          const Tag = block.ordered ? 'ol' : 'ul';
                          return (
                            <Tag
                              key={block.id}
                              className={`${block.ordered ? 'list-decimal' : 'list-disc'} pl-6 space-y-1 text-sm`}
                            >
                              {block.items.map((it, i) => (
                                <li key={i}>{it}</li>
                              ))}
                            </Tag>
                          );
                        }
                        if (block.type === 'table') {
                          return (
                            <div
                              key={block.id}
                              className="overflow-x-auto rounded-xl border"
                              style={{ borderColor: activeTheme.palette.border }}
                            >
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr
                                    style={{
                                      backgroundColor: activeTheme.palette.tableHeaderBg,
                                      color: activeTheme.palette.tableHeaderText,
                                    }}
                                  >
                                    {block.headers.map((h, hi) => (
                                      <th key={hi} className="px-3 py-2 text-left font-bold">
                                        {h}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.rows.map((r, ri) => (
                                    <tr key={ri} className="border-t" style={{ borderColor: activeTheme.palette.border }}>
                                      {r.map((c, ci) => (
                                        <td key={ci} className="px-3 py-2">
                                          {c}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        }
                        if (block.type === 'image') {
                          return (
                            <figure key={block.id} className="max-w-md mx-auto">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={block.url}
                                alt={block.alt || sec.title}
                                className="w-full h-48 object-cover"
                                style={{
                                  borderRadius: activeTheme.imageTreatment.borderRadius,
                                  border: activeTheme.imageTreatment.borderStyle,
                                }}
                              />
                              {block.caption && (
                                <figcaption className="text-xs italic text-center opacity-70 mt-1.5">
                                  {block.caption}
                                </figcaption>
                              )}
                            </figure>
                          );
                        }
                        if (block.type === 'chart') {
                          return (
                            <figure key={block.id} className="max-w-md mx-auto p-3 rounded-xl border" style={{ borderColor: activeTheme.palette.border }}>
                              <div className="font-bold text-xs mb-2">{block.chart.title}</div>
                              <div dangerouslySetInnerHTML={{ __html: renderChartSvgString(block.chart) }} />
                            </figure>
                          );
                        }
                        if (block.type === 'diagram') {
                          return (
                            <div
                              key={block.id}
                              className="w-full overflow-hidden rounded-xl"
                              dangerouslySetInnerHTML={{ __html: renderDiagramSvg(block, primary, accent) }}
                            />
                          );
                        }
                        if (block.type === 'case_study') {
                          return (
                            <div
                              key={block.id}
                              className="p-4 rounded-xl border space-y-1 text-xs"
                              style={{ backgroundColor: activeTheme.palette.surfaceBg, borderColor: activeTheme.palette.border }}
                            >
                              <strong className="uppercase text-[10px]" style={{ color: primary }}>
                                Estudo de Caso: {block.title}
                              </strong>
                              <p>{block.context}</p>
                              <p className="font-bold">{block.outcome}</p>
                            </div>
                          );
                        }
                        if (block.type === 'exercise') {
                          return (
                            <div
                              key={block.id}
                              className="p-4 rounded-xl border-2 border-dashed space-y-1 text-xs"
                              style={{ borderColor: accent }}
                            >
                              <strong className="uppercase text-[10px]" style={{ color: accent }}>
                                Exercício: {block.title}
                              </strong>
                              <p>{block.prompt}</p>
                            </div>
                          );
                        }
                        if (block.type === 'divider') {
                          return (
                            <div key={block.id} className="text-center opacity-50 py-2">
                              — {activeTheme.pageGeometry.ornament} —
                            </div>
                          );
                        }
                        return null;
                      })}
                      {doc.layout.showFooter && (
                        <div className="text-[10px] opacity-50 flex justify-between border-t pt-2" style={{ borderColor: activeTheme.palette.border }}>
                          <span>{doc.layout.footerText || doc.authorName}</span>
                          {doc.layout.showPageNumbers && <span>Página {idx + 3}</span>}
                        </div>
                      )}
                    </section>
                  ))}
              </div>
            </article>
          </div>
        )}

        {/* ETAPA 8 — EXPORTAR & PUBLICAR */}
        {step === 8 && doc && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className={`p-6 rounded-2xl border space-y-4 ${cardClass}`}>
              <div>
                <h3 className="text-xl font-black flex items-center gap-2">
                  <Download className="w-5 h-5 text-orange-600" />
                  Exportação &amp; Publicação Editorial
                </h3>
                <p className="text-xs text-slate-500">
                  Publique diretamente na entrega do seu produto HOT-M, gere o Kit de Vendas 360° ou exporte o documento.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportBinary('pdf')}
                  className="p-4 rounded-2xl border-2 border-orange-500/50 bg-orange-50/50 hover:bg-orange-50 text-left transition disabled:opacity-50"
                >
                  <div className="font-black text-sm text-orange-700">
                    {exportingFormat === 'pdf' ? '⏳ A gerar PDF...' : '📄 Baixar PDF Profissional (.pdf)'}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    PDF vetorial nativo com capa, índice numerado, cabeçalhos, rodapés, tabelas e paginação inteligente.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportBinary('epub')}
                  className="p-4 rounded-2xl border-2 border-sky-500/40 bg-sky-50/40 hover:bg-sky-50 text-left transition disabled:opacity-50"
                >
                  <div className="font-black text-sm text-sky-700">
                    {exportingFormat === 'epub' ? '⏳ A gerar EPUB...' : '📱 Baixar EPUB 3 (.epub)'}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Livro digital responsivo padrão internacional para Kindle, Apple Books e leitores móveis.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportBinary('docx')}
                  className="p-4 rounded-2xl border-2 border-blue-500/40 bg-blue-50/40 hover:bg-blue-50 text-left transition disabled:opacity-50"
                >
                  <div className="font-black text-sm text-blue-700">
                    {exportingFormat === 'docx' ? '⏳ A gerar DOCX...' : '📝 Baixar Word (.docx)'}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Documento Microsoft Word editável com títulos, tabelas e quebras de página preservadas.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={isPublishingAsset}
                  onClick={() => void handlePublishToProduct(false)}
                  className="p-4 rounded-2xl border-2 border-emerald-500/50 bg-emerald-50/50 hover:bg-emerald-50 text-left transition disabled:opacity-50"
                >
                  <div className="font-black text-sm text-emerald-700">
                    {isPublishingAsset
                      ? '📤 A compilar e publicar PDF...'
                      : publishedAssetPath && !publishedInfo?.createdNewProduct
                      ? '✅ PDF Vinculado ao Produto Atual'
                      : `🚀 Publicar no Produto Atual`}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Anexa o PDF à entrega de <strong>{productTitle || 'este produto'}</strong> e publica no Hotplace (se já tiver preço).
                  </p>
                </button>

                <button
                  type="button"
                  disabled={isPublishingAsset}
                  onClick={() => void handlePublishToProduct(true)}
                  className="p-4 rounded-2xl border-2 border-orange-500/60 bg-orange-50/60 hover:bg-orange-50 text-left transition disabled:opacity-50"
                >
                  <div className="font-black text-sm text-orange-700">
                    {isPublishingAsset
                      ? '⏳ A criar novo produto...'
                      : `🆕 Criar Novo Produto "${doc.title.slice(0, 28)}${doc.title.length > 28 ? '…' : ''}"`}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Cria um produto separado em <strong>Meus Produtos</strong> com o título, capa e PDF deste e-book (sem alterar {productTitle || 'o produto atual'}).
                  </p>
                </button>

                {publishedInfo && (
                  <div className="sm:col-span-2 lg:col-span-3 p-4 rounded-2xl border border-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 space-y-2.5">
                    <div className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                      {publishedInfo.createdNewProduct
                        ? `🆕 Novo produto "${publishedInfo.productTitle || doc.title}" criado em Meus Produtos com o PDF já anexado! Defina o preço (ou 0 Kz grátis) para publicar no Hotplace.`
                        : publishedInfo.isPublished
                        ? `🎉 Produto "${publishedInfo.productTitle || doc.title}" publicado no Hotplace com entrega automática!`
                        : `✅ PDF vinculado ao produto "${publishedInfo.productTitle || doc.title}"! Falta apenas definir o preço (ou 0 Kz grátis) para aparecer no Hotplace.`}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {publishedInfo.isPublished && publishedInfo.productSlug && (
                        <a
                          href={`/p/${publishedInfo.productSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                        >
                          🌐 Ver Página Pública
                        </a>
                      )}
                      <a
                        href={`/dashboard/products/${publishedInfo.productId}/edit`}
                        className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold"
                      >
                        {publishedInfo.needsPrice ? '💰 Definir Preço e Publicar →' : '✏️ Editar Produto & Preço'}
                      </a>
                      <a
                        href="/dashboard/products"
                        className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold"
                      >
                        📦 Abrir Meus Produtos
                      </a>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isGeneratingKit}
                  onClick={handleGenerateMarketingKit}
                  className="p-4 rounded-2xl border-2 border-indigo-500/40 bg-indigo-50/40 hover:bg-indigo-50 text-left transition disabled:opacity-50"
                >
                  <div className="font-black text-sm text-indigo-700">
                    {isGeneratingKit ? '🚀 Gerando Kit...' : '🚀 Gerar Kit 360°'}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Copy da página de vendas, 5 anúncios e 3 mensagens de WhatsApp.
                  </p>
                </button>

                {/* Book Trailer Automático — Vídeo Só do E-book (Edição 100% Automática) */}
                <div className="sm:col-span-2 lg:col-span-3">
                  <EbookTrailerStudio
                    doc={doc}
                    productId={productId}
                    studioDark={studioDark}
                    onSuccess={(msg) => setSuccess(msg)}
                    onError={(msg) => setError(msg)}
                  />
                </div>

                {/* Criar Vídeo Whiteboard 2.0 diretamente a partir do eBook */}
                <div className="sm:col-span-2 lg:col-span-3 p-4 rounded-2xl border-2 border-purple-500/45 bg-gradient-to-r from-purple-50/70 via-indigo-50/50 to-orange-50/50 dark:from-purple-950/30 dark:via-indigo-950/25 dark:to-orange-950/20 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-black text-sm text-purple-800 dark:text-purple-200 flex items-center gap-1.5">
                        <span>✏️</span> Criar Vídeo Whiteboard 2.0 deste E-book (MP4 + Voz Neural)
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Transforma automaticamente os capítulos do seu eBook num vídeo animado desenhado à mão (VSL, Reels, TikTok, YouTube ou Capa 8s do Hotplace).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isGeneratingWhiteboard}
                      onClick={() => void handleCreateWhiteboardFromEbook()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-black shadow-sm transition disabled:opacity-50 shrink-0"
                    >
                      <span>🎬</span>
                      <span>
                        {isGeneratingWhiteboard
                          ? 'A gerar cenas animadas...'
                          : `Criar Vídeo Whiteboard 2.0 (${whiteboardAspect})`}
                      </span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-500 mr-1">Formato:</span>
                    {WHITEBOARD_ASPECT_RATIO_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWhiteboardAspect(opt.value)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                          whiteboardAspect === opt.value
                            ? 'bg-purple-600 text-white shadow-2xs'
                            : 'bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-purple-400'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {marketingKit && (
                <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2 text-xs">
                  <div className="font-black text-indigo-700">🎯 {marketingKit.salesPageHeadline}</div>
                  <p className="text-slate-700">{marketingKit.salesPageSubheadline}</p>
                </div>
              )}

              <div className="pt-2 space-y-2">
                <div className="text-xs font-black text-slate-700 dark:text-slate-200">
                  🎨 Criativo Realista para Anúncios &amp; Redes Sociais (Marketing 360°)
                </div>
                <AiImageGeneratorBar
                  subject={marketingKit?.salesPageHeadline || doc.title}
                  context={`${marketingKit?.salesPageSubheadline || doc.subtitle || ''} ${doc.topic || ''}`}
                  purpose="AD_CREATIVE"
                  defaultAspectRatio="1:1"
                  showAspectSelector
                  showInlinePreview
                  buttonLabel="✨ Gerar Criativo Realista IA (2 cr.)"
                  onGenerated={(url) => {
                    updateDoc((prev) => ({
                      ...prev,
                      cover: prev.cover.imageUrl ? prev.cover : { ...prev.cover, imageUrl: url },
                    }));
                  }}
                />
              </div>

              <div className="pt-2">
                <BrandDnaKitPanel
                  subject={doc.cover.title || doc.title}
                  context={`${doc.cover.subtitle || doc.subtitle || ''} ${doc.topic || ''}`}
                  productId={productId}
                  onApplyEbookCover={(url) =>
                    updateDoc((prev) => ({
                      ...prev,
                      cover: {
                        ...prev.cover,
                        imageUrl: url,
                        layout:
                          prev.cover.layout === 'MINIMAL_TYPOGRAPHIC'
                            ? 'EDITORIAL_SPLIT'
                            : prev.cover.layout,
                      },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* Navegação universal entre etapas (Etapa Anterior / Salvar / Próxima Etapa) */}
        <div className={`max-w-5xl mx-auto mt-6 p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 print:hidden ${cardClass}`}>
          <button
            type="button"
            disabled={step <= 1}
            onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as StudioStep) : prev))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-orange-500 text-xs font-bold disabled:opacity-40 transition"
          >
            ← Etapa Anterior
          </button>
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-500">
              Etapa {step} de {STUDIO_STEPS.length} • {STUDIO_STEPS.find((s) => s.id === step)?.short}
            </span>
            {doc && (
              <button
                type="button"
                disabled={isSavingManual}
                onClick={handleSaveManual}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs disabled:opacity-50 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {isSavingManual ? 'A salvar...' : '💾 Salvar eBook'}
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={step >= 8 || (!doc && step >= 2)}
            onClick={() => setStep((prev) => (prev < 8 ? ((prev + 1) as StudioStep) : prev))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold disabled:opacity-40 transition"
          >
            Próxima Etapa →
          </button>
        </div>
      </main>

      {/* Modal Whiteboard Studio 2.0 gerado a partir do E-book */}
      {ebookWhiteboardProject && doc && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm overflow-y-auto p-2 sm:p-4">
          <div className="max-w-7xl mx-auto">
            <WhiteboardStudio2Workspace
              productId={productId}
              productTitle={doc.title}
              initialProject={ebookWhiteboardProject}
              onClose={() => setEbookWhiteboardProject(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
