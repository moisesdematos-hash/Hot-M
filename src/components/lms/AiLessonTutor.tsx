'use client';

import React, { useState } from 'react';

interface AiLessonTutorProps {
  lessonId: string;
  lessonTitle: string;
  lessonContent: string | null;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export default function AiLessonTutor({
  lessonId,
  lessonTitle,
  lessonContent,
}: AiLessonTutorProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `Olá! Sou o seu Tutor IA 24h da HOT-M 🧠. Pergunte-me qualquer coisa sobre a aula "${lessonTitle}"!`,
    },
  ]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isThinking) return;

    const question = input.trim();
    setMessages((prev) => [...prev, { role: 'user', text: question }]);
    setInput('');
    setIsThinking(true);

    try {
      const res = await fetch(`/api/v1/lms/lessons/${lessonId}/tutor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          lessonTitle,
          lessonContent: lessonContent || '',
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.ok
            ? data.answer
            : data.error || 'Não consegui responder agora. Tente novamente.',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Erro de conexão com o Tutor IA.' },
      ]);
    } finally {
      setIsThinking(false);
    }
  }

  return (
    <div className="bg-slate-900 p-6 rounded-2xl border border-indigo-500/30 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
          <span>🧠</span> Tutor IA 24h desta Aula
        </h3>
        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
          ONLINE 24H
        </span>
      </div>

      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-xl text-xs whitespace-pre-line leading-relaxed ${
              m.role === 'user'
                ? 'bg-indigo-600 text-white ml-8'
                : 'bg-slate-950 border border-slate-800 text-slate-200 mr-8'
            }`}
          >
            {m.text}
          </div>
        ))}
        {isThinking && (
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-indigo-400 animate-pulse mr-8">
            🧠 Tutor IA analisando a aula...
          </div>
        )}
      </div>

      <form onSubmit={handleAsk} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte ao Tutor IA sobre esta aula..."
          className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={isThinking || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition disabled:opacity-40"
        >
          Perguntar
        </button>
      </form>
    </div>
  );
}
