'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPreferredHotmVoiceId,
  NEURAL_VOICE_PRESETS,
  savePreferredHotmVoiceId,
} from '@/modules/whiteboard-studio/audio-engine';
import { prepareTextForNaturalSpeech } from '@/modules/whiteboard-studio/speech-sanitizer';

const LUSOPHONE_VOICES = NEURAL_VOICE_PRESETS.filter(
  (v) => v.group === 'ANGOLA' || v.group === 'PORTUGAL' || v.group === 'BRASIL'
);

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
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('ao-duarte');
  const [speechSupported, setSpeechSupported] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSlideIdx(0);
    setSelectedVoiceId(loadPreferredHotmVoiceId());
    setSpeechSupported(true);
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [lessonTitle]);

  async function handleSpeak() {
    handleStopSpeech();
    const rawText = `${lessonTitle}. ${(bodyText || '').replace(/[#*_`]/g, '')}`.trim();
    if (!rawText) return;

    const preset = LUSOPHONE_VOICES.find((v) => v.id === selectedVoiceId) || LUSOPHONE_VOICES[0]!;
    setIsLoadingAudio(true);

    try {
      // 1. Voz Neural HD de Estúdio (Angola / Portugal / Brasil — texto limpo sem símbolos nem palavras cortadas)
      const cleanText = prepareTextForNaturalSpeech(rawText, 2400);
      if (!cleanText) {
        setIsLoadingAudio(false);
        return;
      }

      const res = await fetch('/api/v1/ai-studio/whiteboard/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          locale: preset.locale,
          neuralVoiceId: preset.id,
          rate: speechRate,
          pitch: 1.0,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.audioDataUrl) {
        const audio = new Audio(data.audioDataUrl);
        audioRef.current = audio;
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        setIsLoadingAudio(false);
        setIsSpeaking(true);
        await audio.play();
        return;
      }
    } catch {
      // Fallback para voz local do navegador quando offline
    }

    setIsLoadingAudio(false);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const cleanFallbackText = prepareTextForNaturalSpeech(rawText, 2400);
    if (!cleanFallbackText) return;
    const utterance = new SpeechSynthesisUtterance(cleanFallbackText);
    utterance.lang = preset.locale === 'pt-BR' ? 'pt-BR' : 'pt-PT';
    utterance.rate = speechRate;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  function handleStopSpeech() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsLoadingAudio(false);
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
          <div className="flex items-center gap-1.5 flex-wrap">
            <select
              value={selectedVoiceId}
              onChange={(e) => {
                setSelectedVoiceId(e.target.value);
                savePreferredHotmVoiceId(e.target.value);
              }}
              className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-200 max-w-[215px]"
              title="Escolher voz HD: Angola, Portugal ou Brasil"
            >
              {LUSOPHONE_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <select
              value={speechRate}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
              className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-200"
              title="Velocidade da narração"
            >
              <option value={0.9}>0.9x</option>
              <option value={1.0}>1.0x</option>
              <option value={1.2}>1.2x</option>
              <option value={1.35}>1.35x</option>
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
                disabled={isLoadingAudio}
                onClick={() => void handleSpeak()}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-black transition"
              >
                {isLoadingAudio ? '⏳ A gerar Voz HD...' : '🎙️ Ouvir Aula HD'}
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
