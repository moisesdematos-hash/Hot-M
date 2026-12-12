'use client';

import React, { useEffect, useMemo, useState } from 'react';

interface LessonInteractivePlayerProps {
  lessonTitle: string;
  bodyText: string | null;
}

export default function LessonInteractivePlayer({
  lessonTitle,
  bodyText,
}: LessonInteractivePlayerProps) {
  const slides = useMemo(() => {
    const raw = (bodyText || '').trim();
    if (!raw) {
      return [
        {
          heading: lessonTitle,
          body: 'Esta aula interativa está pronta para estudo. Use o Tutor IA abaixo para tirar dúvidas em tempo real.',
        },
      ];
    }

    const paragraphs = raw
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (paragraphs.length <= 1) {
      return [{ heading: lessonTitle, body: raw }];
    }

    return paragraphs.slice(0, 12).map((p, idx) => {
      const firstLine = p.split('\n')[0] || '';
      const isHeading = firstLine.length < 90 && (firstLine.startsWith('🎯') || firstLine.startsWith('✍️') || firstLine.startsWith('#') || firstLine.endsWith(':'));
      return {
        heading: isHeading ? firstLine.replace(/^#+\s*/, '') : `${lessonTitle} • Parte ${idx + 1}`,
        body: isHeading ? p.split('\n').slice(1).join('\n').trim() || firstLine : p,
      };
    });
  }, [lessonTitle, bodyText]);

  const [slideIdx, setSlideIdx] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    setSlideIdx(0);
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [lessonTitle]);

  function handleSpeak() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const textToRead = `${lessonTitle}. ${(bodyText || '').replace(/[#*_`]/g, '')}`;
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = 'pt-PT';
    utterance.rate = speechRate;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  function handleStopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }

  const currentSlide = slides[Math.min(slideIdx, slides.length - 1)]!;

  return (
    <div className="w-full h-full flex flex-col justify-between bg-gradient-to-br from-slate-900 via-indigo-950/80 to-slate-950 p-5 sm:p-8 text-white">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="px-2.5 py-1 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 text-[10px] font-black uppercase tracking-wider">
          📽️ Aula Interativa • Slide {slideIdx + 1} / {slides.length}
        </span>

        {speechSupported && (
          <div className="flex items-center gap-1.5">
            <select
              value={speechRate}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
              className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-200"
              title="Velocidade da narração"
            >
              <option value={1.0}>1.0x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
            </select>

            {isSpeaking ? (
              <button
                type="button"
                onClick={handleStopSpeech}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black transition"
              >
                ⏹️ Parar Áudio
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSpeak}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition"
              >
                🎧 Ouvir Aula Narrada
              </button>
            )}
          </div>
        )}
      </div>

      {/* Slide Content */}
      <div className="my-auto py-4 max-w-2xl mx-auto text-center space-y-3 overflow-y-auto max-h-[68%]">
        <h3 className="text-base sm:text-xl font-black text-amber-300 leading-snug">
          {currentSlide.heading}
        </h3>
        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
          {currentSlide.body}
        </p>
      </div>

      {/* Bottom Slide Controls */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
        <button
          type="button"
          disabled={slideIdx === 0}
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-bold transition"
        >
          &larr; Anterior
        </button>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === slideIdx ? 'w-6 bg-orange-500' : 'w-2 bg-white/30 hover:bg-white/60'
              }`}
              aria-label={`Slide ${idx + 1}`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={slideIdx >= slides.length - 1}
          onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-30 text-xs font-bold transition"
        >
          Próximo &rarr;
        </button>
      </div>
    </div>
  );
}
