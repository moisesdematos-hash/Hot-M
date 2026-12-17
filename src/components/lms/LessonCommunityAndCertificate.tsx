'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';

interface CommentItem {
  id: string;
  authorName: string;
  isCreatorReply: boolean;
  content: string;
  createdAt: string;
}

interface LessonCommunityProps {
  productId: string;
  lessonId: string;
  progressPercentage: number;
}

export default function LessonCommunityAndCertificate({
  productId,
  lessonId,
  progressPercentage,
}: LessonCommunityProps) {
  const router = useRouter();

  // Comments state
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Review state
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [isPostingReview, setIsPostingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  // Certificate state
  const [isIssuingCert, setIsIssuingCert] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  // #20 Private student notes per lesson
  const notesStorageKey = `hotm_lesson_notes_v1:${productId}:${lessonId}`;
  const [lessonNotes, setLessonNotes] = useState('');
  const [notesSavedAt, setNotesSavedAt] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(notesStorageKey) || '';
      setLessonNotes(saved);
      setNotesSavedAt(null);
    } catch {
      setLessonNotes('');
    }
  }, [notesStorageKey]);

  const handleNotesChange = (val: string) => {
    setLessonNotes(val);
    try {
      window.localStorage.setItem(notesStorageKey, val);
      setNotesSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch {
      // ignore
    }
  };

  const handleExportNotes = () => {
    if (!lessonNotes.trim()) return;
    const blob = new Blob([lessonNotes], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anotacoes-aula-${lessonId.slice(0, 8)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadComments = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/lms/lessons/${lessonId}/comments`);
      const data = await res.json();
      if (res.ok) {
        setComments(data.comments || []);
      }
    } catch {
      // ignore
    }
  }, [lessonId]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!newComment.trim()) return;
    setIsPostingComment(true);
    try {
      const res = await fetch(`/api/v1/lms/lessons/${lessonId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newComment.trim() }),
      });
      if (res.ok) {
        setNewComment('');
        await loadComments();
      }
    } finally {
      setIsPostingComment(false);
    }
  }

  async function handleIssueCertificate() {
    setIsIssuingCert(true);
    setCertError(null);
    try {
      const res = await fetch('/api/v1/certificates/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível emitir o certificado.');
      }
      router.push(`/verify/${data.certificate.verificationCode}`);
    } catch (err: unknown) {
      setCertError(err instanceof Error ? err.message : 'Erro ao emitir certificado.');
    } finally {
      setIsIssuingCert(false);
    }
  }

  async function handlePostReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    setIsPostingReview(true);
    setReviewFeedback(null);
    try {
      const res = await fetch(`/api/v1/products/${productId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment: reviewComment.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewFeedback(`⚠️ ${data.error || 'Erro ao enviar avaliação.'}`);
      } else {
        setReviewFeedback('✅ Avaliação verificada publicada com sucesso! Obrigado pelo feedback.');
        setReviewComment('');
      }
    } catch {
      setReviewFeedback('⚠️ Erro de conexão.');
    } finally {
      setIsPostingReview(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Banner de Certificado (liberado em 100%) */}
      {progressPercentage >= 100 && (
        <div className="p-6 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-emerald-500/20 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-black text-amber-400 uppercase tracking-wider">
              🎓 Parabéns! 100% Concluído
            </span>
            <h3 className="text-lg font-black text-white">
              O seu Certificado Oficial HOT-M já está disponível!
            </h3>
            <p className="text-xs text-slate-300">
              Emita o seu diploma verificável com código de autenticidade e opção de salvar em PDF.
            </p>
            {certError && <p className="text-xs text-red-400 font-bold">⚠️ {certError}</p>}
          </div>
          <button
            onClick={handleIssueCertificate}
            disabled={isIssuingCert}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg transition whitespace-nowrap"
          >
            {isIssuingCert ? 'Emitindo...' : '🎓 Emitir Certificado Oficial'}
          </button>
        </div>
      )}

      {/* 1.5. #20 Anotações Privadas do Aluno nesta Aula */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
            <span>📝</span> Minhas Anotações Privadas desta Aula
          </h3>
          <div className="flex items-center gap-2">
            {notesSavedAt && (
              <span className="text-[11px] text-emerald-400 font-semibold">
                ✓ Guardado às {notesSavedAt}
              </span>
            )}
            <button
              type="button"
              disabled={!lessonNotes.trim()}
              onClick={handleExportNotes}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 transition"
            >
              📥 Exportar (.txt)
            </button>
          </div>
        </div>
        <textarea
          rows={4}
          value={lessonNotes}
          onChange={(e) => handleNotesChange(e.target.value)}
          placeholder="Escreva aqui os seus resumos, insights ou dúvidas desta aula... Tudo é guardado automaticamente no seu dispositivo."
          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500 leading-relaxed"
        />
      </div>

      {/* 2. Dúvidas e Comentários da Aula */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <span>💬</span> Dúvidas &amp; Comunidade desta Aula ({comments.length})
        </h3>

        <form onSubmit={handlePostComment} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Tem alguma dúvida ou comentário sobre esta aula? Escreva aqui..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <button
            type="submit"
            disabled={isPostingComment || !newComment.trim()}
            className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition disabled:opacity-40"
          >
            {isPostingComment ? 'Enviando...' : 'Publicar'}
          </button>
        </form>

        <div className="space-y-3 pt-2">
          {comments.length === 0 ? (
            <p className="text-xs text-slate-500">Seja o primeiro a comentar ou tirar uma dúvida nesta aula.</p>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  c.isCreatorReply
                    ? 'bg-orange-950/30 border-orange-500/40'
                    : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <span>{c.authorName}</span>
                    {c.isCreatorReply && (
                      <span className="px-1.5 py-0.5 rounded bg-orange-600 text-[9px] font-black text-white uppercase">
                        Produtor
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(c.createdAt).toLocaleDateString('pt-AO')}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{c.content}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3. Avaliação Verificada do Curso */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <span>⭐</span> Avaliar Este Curso (Comprador Verificado)
        </h3>

        <form onSubmit={handlePostReview} className="space-y-3">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`text-xl transition ${
                  star <= rating ? 'text-amber-400 scale-110' : 'text-slate-600'
                }`}
              >
                ★
              </button>
            ))}
            <span className="text-xs text-slate-400 ml-1">({rating} de 5 estrelas)</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="O que está achando deste curso? Seu depoimento ajuda outros alunos..."
              className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={isPostingReview || !reviewComment.trim()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition disabled:opacity-40"
            >
              {isPostingReview ? 'Salvando...' : 'Enviar Avaliação'}
            </button>
          </div>
          {reviewFeedback && <p className="text-xs text-slate-300">{reviewFeedback}</p>}
        </form>
      </div>
    </div>
  );
}
