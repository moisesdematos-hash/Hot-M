'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';
import AiImageGeneratorBar from '@/components/ai-studio/AiImageGeneratorBar';
import {
  extractLessonThumbnail,
  injectLessonThumbnail,
  stripLessonThumbnailMeta,
} from '@/modules/lms/lesson-thumbnail-helper';

interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  contentType: 'VIDEO' | 'AUDIO' | 'PDF' | 'TEXT';
  contentUrl: string | null;
  bodyText: string | null;
  orderIndex: number;
}

interface Module {
  id: string;
  courseId: string;
  title: string;
  orderIndex: number;
  lessons: Lesson[];
}

interface CourseData {
  id: string;
  productId: string;
  title: string;
  description: string | null;
  modules: Module[];
}

export default function CreatorCourseEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: productId } = use(params);

  const [course, setCourse] = useState<CourseData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // New module modal/form
  const [isAddingModule, setIsAddingModule] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [isSubmittingModule, setIsSubmittingModule] = useState(false);

  // New lesson form
  const [activeModuleForLesson, setActiveModuleForLesson] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<'VIDEO' | 'AUDIO' | 'PDF' | 'TEXT'>('VIDEO');
  const [lessonUrl, setLessonUrl] = useState('');
  const [lessonBody, setLessonBody] = useState('');
  const [isSubmittingLesson, setIsSubmittingLesson] = useState(false);

  // Edit lesson & Direct Upload & AI Auto-Populate state
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [isGeneratingNetflixCovers, setIsGeneratingNetflixCovers] = useState(false);
  const [netflixCulture, setNetflixCulture] = useState<'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL'>('ANGOLA_AFRICA');
  const [showCourseAiTools, setShowCourseAiTools] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isAutoPopulating, setIsAutoPopulating] = useState(false);
  const [isPublishingCourse, setIsPublishingCourse] = useState(false);

  const handlePublishCourse = async () => {
    setIsPublishingCourse(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'PUBLISHED', reason: 'Publicação directa no Gestor de Curso (LMS)' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível publicar o curso. Verifique se já tem preço/oferta e aulas.');
      }
      setSuccess('🚀 Curso publicado com sucesso no Hotplace!');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar curso.');
    } finally {
      setIsPublishingCourse(false);
    }
  };

  const handleAutoPopulateCourse = async () => {
    if (
      !confirm(
        'Gerar Grade Curricular Completa com IA (4 Módulos × 3 Aulas Profundas = 12 Aulas)?\n\nAs novas aulas serão adicionadas automaticamente à Área de Membros deste curso.'
      )
    ) {
      return;
    }
    setIsAutoPopulating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/lms/courses/${productId}/auto-populate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modulesCount: 4, lessonsPerModule: 3 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar grade completa');
      setSuccess(data.message || 'Grade completa gerada com sucesso!');
      await loadCurriculum();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar grade do curso');
    } finally {
      setIsAutoPopulating(false);
    }
  };

  const handleUploadLessonMedia = async (
    file: File,
    type: 'VIDEO' | 'AUDIO' | 'PDF' | 'TEXT',
    onUrl: (url: string) => void
  ) => {
    setIsUploadingMedia(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', type === 'PDF' ? 'digital_assets' : 'course_videos');
      const res = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao enviar arquivo');
      onUrl(data.publicUrl || data.path || '');
      setSuccess(`📤 Arquivo "${file.name}" carregado com sucesso!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro no upload do arquivo da aula');
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleSaveEditLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLesson) return;
    setIsSavingEdit(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/v1/lms/lessons/${editingLesson.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editingLesson.title,
          contentType: editingLesson.contentType,
          contentUrl: editingLesson.contentUrl || null,
          bodyText: editingLesson.bodyText || null,
          orderIndex: editingLesson.orderIndex,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar aula');
      setSuccess('✅ Aula atualizada com sucesso!');
      setEditingLesson(null);
      await loadCurriculum();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar aula');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const loadCurriculum = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/lms/courses/${productId}`);
      const data = await res.json();

      if (res.ok) {
        setCourse(data);
      } else {
        setError(data.error || 'Falha ao carregar grade do curso.');
      }
    } catch {
      setError('Erro de conexão ao carregar dados do curso.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadCurriculum();
  }, [loadCurriculum]);

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModuleTitle.trim()) return;

    setIsSubmittingModule(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/lms/courses/${productId}/modules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newModuleTitle.trim(),
          orderIndex: course?.modules.length ?? 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao criar módulo.');
      }

      setSuccess('Módulo criado com sucesso!');
      setNewModuleTitle('');
      setIsAddingModule(false);
      await loadCurriculum();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao criar módulo.');
    } finally {
      setIsSubmittingModule(false);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!confirm('Deseja realmente excluir este módulo e todas as suas aulas?')) return;

    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/lms/modules/${moduleId}`, {
        method: 'DELETE',
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao excluir módulo.');
      }

      setSuccess('Módulo excluído com sucesso.');
      await loadCurriculum();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir módulo.');
    }
  };

  const handleCreateLesson = async (e: React.FormEvent, moduleId: string) => {
    e.preventDefault();
    if (!lessonTitle.trim()) return;

    setIsSubmittingLesson(true);
    setError(null);
    setSuccess(null);

    try {
      const currentMod = course?.modules.find((m) => m.id === moduleId);
      const res = await fetch(`/api/v1/lms/modules/${moduleId}/lessons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: lessonTitle.trim(),
          contentType: lessonType,
          contentUrl: lessonUrl.trim() || undefined,
          bodyText: lessonBody.trim() || undefined,
          orderIndex: currentMod?.lessons.length ?? 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao adicionar aula.');
      }

      setSuccess('Aula adicionada com sucesso!');
      setLessonTitle('');
      setLessonUrl('');
      setLessonBody('');
      setActiveModuleForLesson(null);
      await loadCurriculum();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao adicionar aula.');
    } finally {
      setIsSubmittingLesson(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!confirm('Deseja realmente remover esta aula?')) return;

    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/v1/lms/lessons/${lessonId}`, {
        method: 'DELETE',
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao remover aula.');
      }

      setSuccess('Aula excluída com sucesso.');
      await loadCurriculum();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao remover aula.');
    }
  };

  const handleGenerateAllNetflixCovers = async () => {
    if (!course) return;
    const allLessons = course.modules.flatMap((m) =>
      m.lessons.map((l) => ({ moduleTitle: m.title, lesson: l }))
    );
    if (allLessons.length === 0) {
      setError('Adicione pelo menos 1 aula antes de gerar as capas estilo Netflix.');
      return;
    }

    setIsGeneratingNetflixCovers(true);
    setError(null);
    setSuccess(null);

    let done = 0;
    let updated = 0;
    try {
      for (const item of allLessons) {
        setSuccess(`🎬 A gerar capa Netflix (${done + 1}/${allLessons.length}): ${item.lesson.title}...`);
        const imgRes = await fetch('/api/v1/ai-studio/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: item.lesson.title,
            context: `Aula do curso "${course.title}" — Módulo "${item.moduleTitle}". Miniatura estilo Netflix/MasterClass.`,
            purpose: 'SALES_BANNER',
            style: 'EDITORIAL',
            culture: netflixCulture,
            aspectRatio: '16:9',
          }),
        });
        done += 1;
        if (!imgRes.ok) continue;
        const imgData = await imgRes.json();
        if (!imgData.imageUrl) continue;

        const nextBody = injectLessonThumbnail(item.lesson.bodyText, imgData.imageUrl);
        const saveRes = await fetch(`/api/v1/lms/lessons/${item.lesson.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: item.lesson.title,
            contentType: item.lesson.contentType,
            contentUrl: item.lesson.contentUrl || null,
            bodyText: nextBody,
            orderIndex: item.lesson.orderIndex,
          }),
        });
        if (saveRes.ok) updated += 1;
      }

      await loadCurriculum();
      setSuccess(
        updated > 0
          ? `🎬 Capas estilo Netflix aplicadas em ${updated}/${allLessons.length} aulas! Clique em "Ver como Aluno" para conferir.`
          : 'Não foi possível gerar capas neste momento. Tente novamente em segundos.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar capas Netflix.');
    } finally {
      setIsGeneratingNetflixCovers(false);
    }
  };

  const totalLessons = course?.modules.reduce((acc, m) => acc + m.lessons.length, 0) ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-11 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-sm text-slate-500 mb-1">
              <Link href="/dashboard/products" className="hover:text-blue-600 transition-colors">
                Produtos
              </Link>
              <span>/</span>
              <span className="text-slate-900 font-medium">Gestão do Curso (LMS)</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Grade Curricular: {course?.title || 'Curso Digital'}
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowCourseAiTools((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-black text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition"
            >
              <span>✨ IA do Curso</span>
              <span>{showCourseAiTools ? '▲' : '▼'}</span>
            </button>
            <button
              onClick={() => setIsAddingModule(true)}
              className="inline-flex items-center px-3.5 py-2 text-xs font-bold text-white bg-blue-600 rounded-lg shadow-sm hover:bg-blue-700 transition-colors"
            >
              + Novo Módulo
            </button>
            <Link
              href={`/library/courses/${productId}`}
              className="inline-flex items-center px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-50 transition-colors"
            >
              👁️ Ver como Aluno
            </Link>
            <button
              type="button"
              disabled={isPublishingCourse}
              onClick={() => void handlePublishCourse()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm disabled:opacity-50 transition"
            >
              <span>🚀</span>
              <span>{isPublishingCourse ? 'A publicar...' : 'Publicar Curso'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {showCourseAiTools && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-purple-50 to-orange-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-black text-indigo-900">✨ Superpoderes IA do Curso</div>
              <p className="text-[11px] text-slate-600">
                Gere a grade completa de aulas ou capas cinematográficas estilo Netflix em 1 clique.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={netflixCulture}
                onChange={(e) => setNetflixCulture(e.target.value as 'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL')}
                className="px-2.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-lg"
                title="Identidade cultural das capas IA"
              >
                <option value="ANGOLA_AFRICA">🇦🇴 Angola &amp; África</option>
                <option value="CPLP">🌍 CPLP</option>
                <option value="GLOBAL">🌐 Global</option>
              </select>
              <button
                type="button"
                disabled={isGeneratingNetflixCovers || totalLessons === 0}
                onClick={() => void handleGenerateAllNetflixCovers()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-500 hover:to-orange-500 rounded-lg shadow-sm disabled:opacity-50 transition"
              >
                <span>🎬</span>
                <span>
                  {isGeneratingNetflixCovers
                    ? 'Gerando Capas Netflix...'
                    : `Capas Netflix IA (${totalLessons})`}
                </span>
              </button>
              <button
                type="button"
                disabled={isAutoPopulating}
                onClick={() => void handleAutoPopulateCourse()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 rounded-lg shadow-sm disabled:opacity-50 transition"
              >
                <span>⚡</span>
                <span>{isAutoPopulating ? 'Gerando 12 Aulas...' : 'Gerar Grade Completa IA'}</span>
              </button>
            </div>
          </div>
        )}
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
          <strong>📌 Política de Vídeos &amp; Materiais Externos:</strong> Hospede as videoaulas no <strong>YouTube em modo «Não Listado» (Unlisted)</strong> ou <strong>Vimeo Privado</strong> (nunca vídeos públicos gratuitos) e configure PDFs no <strong>Google Drive</strong> como <em>«Qualquer pessoa com o link pode ver»</em>. Mantenha todos os links activos ({' '}
          <Link href="/terms#hospedagem-externa" target="_blank" className="underline font-bold">
            Termos de Hospedagem HOT-M
          </Link>
          ).
        </div>
        {/* Notifications */}
        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2">✕</button>
          </div>
        )}
        {success && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center justify-between">
            <span>{success}</span>
            <button onClick={() => setSuccess(null)} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* Stats bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Módulos</span>
            <p className="text-2xl font-black text-slate-900 mt-1">{course?.modules.length ?? 0}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total de Aulas</span>
            <p className="text-2xl font-black text-blue-600 mt-1">{totalLessons}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Entrega</span>
            <p className="text-base font-bold text-emerald-600 mt-2">Área de Membros Nativa</p>
          </div>
        </div>

        {/* Add module form modal */}
        {isAddingModule && (
          <div className="bg-white p-6 rounded-2xl border border-blue-200 shadow-sm bg-blue-50/20">
            <h3 className="text-base font-bold text-slate-900 mb-4">Adicionar Novo Módulo</h3>
            <form onSubmit={handleCreateModule} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Título do Módulo</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Módulo 1 — Fundamentos do Negócio Digital"
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsAddingModule(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingModule}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSubmittingModule ? 'Salvando...' : 'Salvar Módulo'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Loading state */}
        {isLoading && (
          <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
            <p className="text-slate-500 text-sm animate-pulse">Carregando módulos e aulas do curso...</p>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && (!course?.modules || course.modules.length === 0) && (
          <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3 text-xl font-bold">
              📚
            </div>
            <h3 className="text-base font-semibold text-slate-900">Nenhum módulo criado ainda</h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Comece adicionando módulos para estruturar as etapas de aprendizado dos seus alunos.
            </p>
            <button
              type="button"
              disabled={isPublishingCourse}
              onClick={() => void handlePublishCourse()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-black text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm disabled:opacity-50 transition"
            >
              <span>🚀</span>
              <span>{isPublishingCourse ? 'A publicar...' : 'Publicar Curso'}</span>
            </button>
            <button
              onClick={() => setIsAddingModule(true)}
              className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Criar Primeiro Módulo
            </button>
          </div>
        )}

        {/* Modules & Lessons List */}
        {!isLoading && course?.modules && course.modules.length > 0 && (
          <div className="space-y-4">
            {course.modules.map((mod, modIdx) => (
              <div
                key={mod.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                {/* Module Header */}
                <div className="p-5 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                      {modIdx + 1}
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{mod.title}</h3>
                      <p className="text-xs text-slate-500">{mod.lessons.length} aulas cadastradas</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        setActiveModuleForLesson(activeModuleForLesson === mod.id ? null : mod.id);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
                    >
                      + Nova Aula
                    </button>
                    <button
                      onClick={() => handleDeleteModule(mod.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                    >
                      Excluir Módulo
                    </button>
                  </div>
                </div>

                {/* Add Lesson Form */}
                {activeModuleForLesson === mod.id && (
                  <div className="p-5 bg-blue-50/30 border-b border-blue-100">
                    <h4 className="text-sm font-bold text-slate-900 mb-3">Adicionar Aula ao Módulo {modIdx + 1}</h4>
                    <form onSubmit={(e) => handleCreateLesson(e, mod.id)} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Título da Aula</label>
                          <input
                            type="text"
                            required
                            placeholder="Ex: Aula 01 — Boas-vindas e Visão Geral"
                            value={lessonTitle}
                            onChange={(e) => setLessonTitle(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Conteúdo</label>
                          <select
                            value={lessonType}
                            onChange={(e) => setLessonType(e.target.value as 'VIDEO' | 'AUDIO' | 'PDF' | 'TEXT')}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 bg-white"
                          >
                            <option value="VIDEO">Vídeo (YouTube / Vimeo / MP4)</option>
                            <option value="AUDIO">Áudio / Podcast</option>
                            <option value="PDF">Material PDF / Ebook</option>
                            <option value="TEXT">Artigo / Texto</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="block text-xs font-semibold text-slate-700">
                            URL do Conteúdo {lessonType === 'VIDEO' ? '(YouTube / Vimeo / MP4)' : '(Download ou mídia)'}
                          </label>
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-50 hover:bg-orange-100 text-orange-700 text-[11px] font-bold border border-orange-200">
                            <span>{isUploadingMedia ? '⏳ Enviando...' : '📤 Upload Direto (MP4/MP3/PDF)'}</span>
                            <input
                              type="file"
                              className="hidden"
                              disabled={isUploadingMedia}
                              accept="video/*,audio/*,application/pdf"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadLessonMedia(f, lessonType, setLessonUrl);
                              }}
                            />
                          </label>
                        </div>
                        <input
                          type="url"
                          placeholder="https://... (ou clique em Upload Direto acima)"
                          value={lessonUrl}
                          onChange={(e) => setLessonUrl(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 font-mono text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Notas, Material de Apoio ou Transcrição
                        </label>
                        <textarea
                          rows={3}
                          placeholder="Texto de apoio, resumo dos conceitos e links complementares..."
                          value={lessonBody}
                          onChange={(e) => setLessonBody(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="flex justify-end space-x-3">
                        <button
                          type="button"
                          onClick={() => setActiveModuleForLesson(null)}
                          className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmittingLesson}
                          className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                        >
                          {isSubmittingLesson ? 'Salvando...' : 'Adicionar Aula'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* Lessons in module */}
                {mod.lessons.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400">
                    Nenhuma aula cadastrada neste módulo ainda.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {mod.lessons.map((lesson, lIdx) => (
                      <div
                        key={lesson.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <span className="text-xs font-bold text-slate-400 w-5 text-right">
                            {lIdx + 1}.
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            lesson.contentType === 'VIDEO'
                              ? 'bg-red-50 text-red-600'
                              : lesson.contentType === 'AUDIO'
                              ? 'bg-purple-50 text-purple-600'
                              : lesson.contentType === 'PDF'
                              ? 'bg-amber-50 text-amber-600'
                              : 'bg-emerald-50 text-emerald-600'
                          }`}>
                            {lesson.contentType}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-slate-900">{lesson.title}</p>
                            {lesson.contentUrl && (
                              <p className="text-xs text-slate-400 font-mono truncate max-w-md">
                                {lesson.contentUrl}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => setEditingLesson(lesson)}
                            className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors"
                            title="Editar aula"
                          >
                            ✏️ Editar
                          </button>
                          <button
                            onClick={() => handleDeleteLesson(lesson.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors text-xs"
                            title="Remover aula"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Modal de Edição Completa de Aula */}
      {editingLesson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-black text-slate-900">✏️ Editar Aula</h3>
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 font-bold"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEditLesson} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Título</label>
                  <input
                    type="text"
                    required
                    value={editingLesson.title}
                    onChange={(e) => setEditingLesson({ ...editingLesson, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Formato</label>
                  <select
                    value={editingLesson.contentType}
                    onChange={(e) =>
                      setEditingLesson({
                        ...editingLesson,
                        contentType: e.target.value as 'VIDEO' | 'AUDIO' | 'PDF' | 'TEXT',
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="VIDEO">Vídeo</option>
                    <option value="AUDIO">Áudio</option>
                    <option value="PDF">PDF</option>
                    <option value="TEXT">Texto / Slides</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">URL / Mídia</label>
                  <label className="cursor-pointer px-2.5 py-1 rounded-md bg-orange-50 hover:bg-orange-100 text-orange-700 text-[11px] font-bold border border-orange-200">
                    {isUploadingMedia ? '⏳ Enviando...' : '📤 Upload Novo Arquivo'}
                    <input
                      type="file"
                      className="hidden"
                      disabled={isUploadingMedia}
                      accept="video/*,audio/*,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void handleUploadLessonMedia(f, editingLesson.contentType, (url) =>
                            setEditingLesson((prev) => (prev ? { ...prev, contentUrl: url } : prev))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={editingLesson.contentUrl || ''}
                  onChange={(e) => setEditingLesson({ ...editingLesson, contentUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  🎬 Capa Estilo Netflix da Aula (Área de Membros)
                </label>
                {extractLessonThumbnail(editingLesson.bodyText) && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={extractLessonThumbnail(editingLesson.bodyText) || ''}
                    alt={editingLesson.title}
                    className="w-full max-w-sm h-32 object-cover rounded-xl border border-slate-200 shadow-xs"
                  />
                )}
                <AiImageGeneratorBar
                  subject={editingLesson.title}
                  context={`Aula do curso "${course?.title || ''}". Miniatura cinematográfica estilo Netflix.`}
                  purpose="SALES_BANNER"
                  defaultAspectRatio="16:9"
                  buttonLabel="🎬 Gerar Capa Netflix IA (2 cr.)"
                  onGenerated={(url) =>
                    setEditingLesson((prev) =>
                      prev ? { ...prev, bodyText: injectLessonThumbnail(prev.bodyText, url) } : prev
                    )
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Conteúdo / Roteiro / Material de Apoio
                </label>
                <textarea
                  rows={8}
                  value={stripLessonThumbnailMeta(editingLesson.bodyText)}
                  onChange={(e) => {
                    const existingThumb = extractLessonThumbnail(editingLesson.bodyText);
                    const nextVal = existingThumb
                      ? injectLessonThumbnail(e.target.value, existingThumb)
                      : e.target.value;
                    setEditingLesson({ ...editingLesson, bodyText: nextVal });
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingLesson(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
                >
                  {isSavingEdit ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
