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
  const [title, setTitle] = useState(productTitle || '');
  const [topic, setTopic] = useState(productTitle || '');
  const [targetAudience, setTargetAudience] = useState('Empreendedores e alunos em Angola');
  const [scriptInput, setScriptInput] = useState('');
  const [visualStyle, setVisualStyle] = useState<VisualStyle>('COLORFUL_PREMIUM');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [language, setLanguage] = useState<'pt-AO' | 'pt-PT' | 'en' | 'fr' | 'es'>('pt-AO');
  const [character, setCharacter] = useState<CartoonCharacter>('professor');

  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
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

  async function handleCreateWhiteboardProject(e: React.FormEvent) {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setSuccess(null);

    try {
      const effectiveScript =
        scriptInput.trim() ||
        `Aula completa sobre ${topic} direcionada para ${targetAudience}. Vamos explorar os fundamentos, o passo a passo prático, os erros comuns a evitar e o plano de ação para resultados imediatos.`;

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

    try {
      const res = await fetch('/api/v1/ai-studio/ebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || productTitle,
          topic: topic.trim() || productTitle,
          targetAudience,
          scenes: activeEditor?.scenes || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar E-book');

      setEbook(data.ebook);
      setSuccess('📘 E-book, Guia de Estudo, Glossário e Quiz gerados com sucesso! Clique em Imprimir/PDF para exportar.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar E-book.');
    } finally {
      setIsGenerating(false);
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
    return (
      <div className="space-y-6">
        <form
          onSubmit={handleGenerateEbook}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-black">📘 E-book &amp; Material Didático Builder</h2>
            <p className="text-xs text-slate-500">
              Gere E-book completo, capítulos coerentes com o curso, glossário e questionário de avaliação prontos para exportar em PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Título do E-book / Apostila *</label>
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
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow transition disabled:opacity-50"
          >
            {isGenerating ? '📘 Escrevendo E-book + Quiz...' : '📘 Gerar E-book, Guia de Estudo & Quiz'}
          </button>
        </form>

        {error && <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">⚠️ {error}</div>}
        {success && <div className="p-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{success}</div>}

        {ebook && (
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 space-y-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <span className="text-[11px] font-black uppercase text-orange-600">
                  HOT-M E-BOOK STUDIO ({ebook.generatedBy === 'GROQ_AI' ? 'Groq IA' : 'Studio'})
                </span>
                <h2 className="text-2xl font-black mt-1">{ebook.title}</h2>
                <p className="text-sm text-slate-500">{ebook.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold print:hidden"
              >
                🖨️ Exportar / Salvar PDF
              </button>
            </div>

            <p className="text-sm leading-relaxed text-slate-700">{ebook.introduction}</p>

            <div className="space-y-6">
              {ebook.chapters.map((ch) => (
                <div key={ch.number} className="space-y-2 border-t border-slate-100 pt-4">
                  <h3 className="text-lg font-black text-slate-900">
                    Capítulo {ch.number}: {ch.title}
                  </h3>
                  <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{ch.content}</p>
                  {ch.keyTakeaways.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1 pt-1">
                      {ch.keyTakeaways.map((k, i) => (
                        <li key={i}>{k}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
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

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Texto Base / Roteiro / Documento (Opcional — se deixar vazio a Groq IA escreve do zero)
              </label>
              <textarea
                rows={3}
                value={scriptInput}
                onChange={(e) => setScriptInput(e.target.value)}
                placeholder="Cole aqui um texto, resumo ou roteiro existente, ou deixe em branco para a IA criar automaticamente..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Estilo Visual</label>
                <select
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value as VisualStyle)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="COLORFUL_PREMIUM">🎨 Colorful Premium (Padrão)</option>
                  <option value="CLASSIC_WHITEBOARD">✏️ Classic Whiteboard</option>
                  <option value="CARTOON_ANIMATION">🎭 Cartoon Animation</option>
                  <option value="HYBRID_WHITEBOARD">⚡ Hybrid Whiteboard</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Personagem Cartoon</label>
                <select
                  value={character}
                  onChange={(e) => setCharacter(e.target.value as CartoonCharacter)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="professor">👔 Prof. Mateus</option>
                  <option value="empresaria">💼 Dra. Beatriz</option>
                  <option value="estudante">🎓 João (Aluno)</option>
                  <option value="tecnico">💻 Eng. Wilson</option>
                  <option value="medica">🩺 Dra. Ana</option>
                  <option value="none">Sem personagem</option>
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
                <label className="block text-xs font-bold text-slate-500 mb-1">Formato do Vídeo</label>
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
