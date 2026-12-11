'use client';

import React, { useEffect, useState, useCallback } from 'react';
import WhiteboardVisualEditor, { EditorProjectState } from './WhiteboardVisualEditor';
import type {
  AspectRatio,
  CartoonCharacter,
  GeneratedEbook,
  VisualStyle,
  WhiteboardScene,
} from '@/modules/ai-studio/whiteboard-service';
import type { WhiteboardProjectRecord } from '@/modules/ai-studio/whiteboard-project-service';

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
  const [targetAudience, setTargetAudience] = useState('Empreendedores e alunos em Angola');
  const [knowledgeLevel, setKnowledgeLevel] = useState('Iniciante ao Avançado');
  const [tone, setTone] = useState('Didático, claro e motivacional');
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
  const [ebookChaptersCount, setEbookChaptersCount] = useState<number>(5);
  const [ebookMinWords, setEbookMinWords] = useState<number>(1500);
  const [ebookProgress, setEbookProgress] = useState<string | null>(null);
  const [expandingChapterNum, setExpandingChapterNum] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (productTitle) {
      setTitle((prev) => prev || productTitle);
      setTopic((prev) => prev || productTitle);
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

  async function handleGenerateEbook(e: React.FormEvent) {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setSuccess(null);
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

      const draftBook: GeneratedEbook = data.ebook;
      setEbook(draftBook);

      // Step 2: Write each chapter deeply (>= 1500 words) one by one
      const completedChapters = [...draftBook.chapters];
      for (let i = 0; i < completedChapters.length; i++) {
        const ch = completedChapters[i]!;
        setEbookProgress(
          `2/2 — A redigir Capítulo ${ch.number} de ${completedChapters.length}: "${ch.title}" (meta: ≥ ${safeMinWords.toLocaleString('pt-AO')} palavras)...`
        );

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
          }),
        });
        const chData = await chRes.json();
        if (!chRes.ok) throw new Error(chData.error || `Erro ao redigir Capítulo ${ch.number}`);

        completedChapters[i] = {
          ...ch,
          content: chData.content || ch.content,
          keyTakeaways:
            Array.isArray(chData.keyTakeaways) && chData.keyTakeaways.length > 0
              ? chData.keyTakeaways
              : ch.keyTakeaways,
          wordCount: chData.wordCount || 0,
        };

        setEbook({
          ...draftBook,
          chapters: [...completedChapters],
        });
      }

      const totalWords = completedChapters.reduce((acc, c) => acc + (c.wordCount || 0), 0);
      setSuccess(
        `📘 E-book completo gerado com ${completedChapters.length} capítulos e ${totalWords.toLocaleString('pt-AO')} palavras! Clique em Exportar / Salvar PDF.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar E-book.');
    } finally {
      setEbookProgress(null);
      setIsGenerating(false);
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
    const totalWords = ebook
      ? ebook.chapters.reduce(
          (acc, ch) => acc + (ch.wordCount || ch.content.trim().split(/\s+/).filter(Boolean).length),
          0
        )
      : 0;

    return (
      <div className="space-y-6">
        <form
          onSubmit={handleGenerateEbook}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm print:hidden"
        >
          <div>
            <h2 className="text-lg font-black">📘 E-book &amp; Livro Digital Profissional Builder</h2>
            <p className="text-xs text-slate-500">
              Configure o número de módulos/capítulos e o mínimo de palavras por capítulo (≥ 1.500 palavras). A IA escreve cada capítulo em profundidade com estudos de caso, passo a passo, glossário e questionário prontos para PDF.
            </p>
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
              <label className="block text-xs font-bold text-slate-500 mb-1">Público-Alvo</label>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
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
              <label className="block text-xs font-bold text-slate-500 mb-1">Idioma</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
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
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
              >
                <option value="Didático, técnico e prático">Didático, Técnico &amp; Prático</option>
                <option value="Profissional e Executivo">Profissional &amp; Executivo</option>
                <option value="Académico e Aprofundado">Académico &amp; Aprofundado</option>
                <option value="Conversacional e Motivacional">Conversacional &amp; Motivacional</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <button
              type="submit"
              disabled={isGenerating}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow transition disabled:opacity-50"
            >
              {isGenerating
                ? '📘 A redigir capítulos em profundidade...'
                : `📘 Gerar E-book (${ebookChaptersCount} Capítulos • ≥ ${(ebookChaptersCount * ebookMinWords).toLocaleString('pt-AO')} palavras)`}
            </button>
            <span className="text-[11px] text-slate-500">
              Estimativa: ~{ebookChaptersCount} capítulos × {ebookMinWords.toLocaleString('pt-AO')}+ palavras (redação capítulo a capítulo sem timeouts).
            </span>
          </div>

          {ebookProgress && (
            <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              ⏳ {ebookProgress}
            </div>
          )}
        </form>

        {error && <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">⚠️ {error}</div>}
        {success && <div className="p-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{success}</div>}

        {ebook && (
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 space-y-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <span className="text-[11px] font-black uppercase text-orange-600">
                  HOT-M E-BOOK STUDIO ({ebook.generatedBy === 'GROQ_AI' ? 'Groq IA' : 'Studio'}) &bull; {ebook.chapters.length} Capítulos &bull; {totalWords.toLocaleString('pt-AO')} palavras
                </span>
                <h2 className="text-2xl font-black mt-1">{ebook.title}</h2>
                <p className="text-sm text-slate-500">{ebook.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold print:hidden whitespace-nowrap"
              >
                🖨️ Exportar / Salvar PDF
              </button>
            </div>

            <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">{ebook.introduction}</p>

            <div className="space-y-8">
              {ebook.chapters.map((ch) => {
                const wc = ch.wordCount || ch.content.trim().split(/\s+/).filter(Boolean).length;
                return (
                  <div key={ch.number} className="space-y-3 border-t border-slate-200 pt-5">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <h3 className="text-xl font-black text-slate-900">
                        Capítulo {ch.number}: {ch.title}
                      </h3>
                      <div className="flex items-center gap-2 print:hidden">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            wc >= ebookMinWords
                              ? 'bg-emerald-100 text-emerald-700'
                              : wc > 0
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {wc > 0 ? `${wc.toLocaleString('pt-AO')} palavras` : '⏳ A redigir...'}
                        </span>
                        {wc > 0 && (
                          <button
                            type="button"
                            disabled={expandingChapterNum === ch.number || isGenerating}
                            onClick={() => handleExpandEbookChapter(ch.number)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold transition disabled:opacity-50"
                          >
                            {expandingChapterNum === ch.number ? '✨ Expandindo...' : '✨ Expandir +650 palavras'}
                          </button>
                        )}
                      </div>
                    </div>

                    {ch.content ? (
                      <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed space-y-2">
                        {ch.content}
                      </div>
                    ) : (
                      <p className="text-xs italic text-slate-400">
                        Aguardando redação completa deste capítulo (mín. {ebookMinWords.toLocaleString('pt-AO')} palavras)...
                      </p>
                    )}

                    {ch.keyTakeaways.length > 0 && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[10px] font-black uppercase text-slate-500">
                          ✅ Pontos-Chave do Capítulo {ch.number}
                        </span>
                        <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                          {ch.keyTakeaways.map((k, i) => (
                            <li key={i}>{k}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {ebook.quiz.length > 0 && (
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <h3 className="text-base font-black">📝 Questionário de Avaliação</h3>
                {ebook.quiz.map((q, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                    <p className="font-bold">
                      {idx + 1}. {q.question}
                    </p>
                    <ul className="space-y-1 pl-3">
                      {q.options.map((opt, oIdx) => (
                        <li key={oIdx} className={oIdx === q.correctIndex ? 'font-bold text-emerald-700' : ''}>
                          {String.fromCharCode(65 + oIdx)}) {opt} {oIdx === q.correctIndex ? '✓' : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {ebook.glossary.length > 0 && (
              <div className="border-t border-slate-200 pt-5 space-y-2">
                <h3 className="text-base font-black">📖 Glossário Essencial</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {ebook.glossary.map((g, i) => (
                    <div key={i} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <strong className="block text-slate-900">{g.term}</strong>
                      <span className="text-slate-600">{g.definition}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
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
