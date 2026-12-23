'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Headphones,
  Monitor,
  Smartphone,
  Download,
  Play,
  Pause,
  Square,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  BookMarked,
} from 'lucide-react';
import type { EditorialDocumentV2 } from '@/modules/ebook-studio/types';
import { getEditorialTheme } from '@/modules/ebook-studio/themes';

type PresentationMode = 'FLIPBOOK' | 'AUDIOBOOK' | 'WEB_READER' | 'MOCKUP_3D';
type ReaderTheme = 'LIGHT' | 'SEPIA' | 'DARK';

interface EbookPresentationSuiteProps {
  doc: EditorialDocumentV2;
  onExportFormat?: (format: 'pdf' | 'epub' | 'docx') => void;
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/[#*_`~>|[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSectionText(sec: EditorialDocumentV2['sections'][number]): string {
  const parts: string[] = [sec.title];
  for (const b of sec.blocks) {
    if ('text' in b && typeof b.text === 'string' && b.text.trim()) {
      parts.push(b.text.trim());
    } else if ('items' in b && Array.isArray(b.items)) {
      for (const item of b.items) {
        if (typeof item === 'string') parts.push(item);
        else if (item && typeof item === 'object' && 'text' in item) {
          parts.push(String((item as { text: string }).text));
        }
      }
    }
  }
  return parts.join('. ');
}

function buildStandaloneHtml(doc: EditorialDocumentV2, primary: string, bg: string): string {
  const sections = doc.sections.filter((s) => s.enabled);
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const chaptersHtml = sections
    .map((sec, i) => {
      const blocksHtml = sec.blocks
        .map((b) => {
          if (b.type === 'heading') return `<h3>${esc(b.text)}</h3>`;
          if (b.type === 'paragraph') return `<p>${esc(b.text)}</p>`;
          if (b.type === 'quote') return `<blockquote>"${esc(b.text)}"</blockquote>`;
          if (b.type === 'image')
            return `<figure><img src="${esc(b.url)}" alt="${esc(b.caption || sec.title)}" />${
              b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''
            }</figure>`;
          if (b.type === 'list')
            return `<ul>${b.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul>`;
          return '';
        })
        .join('\n');
      return `<section class="page" data-idx="${i + 1}"><h2>${i + 1}. ${esc(sec.title)}</h2>${blocksHtml}</section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${esc(doc.language || 'pt-AO')}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(doc.cover.title || doc.title)} — E-book Interativo HOT-M</title>
<style>
  body { margin:0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background:#0f172a; color:#f8fafc; }
  .bar { position:sticky; top:0; z-index:20; display:flex; gap:8px; flex-wrap:wrap; align-items:center; justify-content:space-between; padding:12px 18px; background:#020617; border-bottom:1px solid #1e293b; }
  .btn { border:1px solid #334155; background:#1e293b; color:#fff; padding:8px 14px; border-radius:10px; font-weight:700; cursor:pointer; font-size:12px; }
  .btn.active { background:${primary}; border-color:${primary}; }
  main { max-width:840px; margin:24px auto; padding:0 16px 60px; }
  .cover { background:${bg}; color:#fff; padding:48px 32px; border-radius:20px; margin-bottom:24px; box-shadow:0 20px 50px rgba(0,0,0,.4); }
  .cover h1 { font-size:34px; margin:12px 0; line-height:1.15; }
  .page { background:#ffffff; color:#0f172a; padding:32px; border-radius:18px; margin-bottom:20px; line-height:1.75; box-shadow:0 10px 30px rgba(0,0,0,.25); }
  body.dark .page { background:#111827; color:#e2e8f0; }
  body.sepia .page { background:#f8f1e3; color:#3b2f2f; }
  .page h2 { color:${primary}; margin-top:0; }
  .page img { max-width:100%; border-radius:12px; margin:12px 0; }
  blockquote { border-left:4px solid ${primary}; padding-left:14px; font-style:italic; opacity:.9; }
</style>
</head>
<body>
  <div class="bar">
    <strong>📘 ${esc(doc.cover.title || doc.title)}</strong>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button class="btn" onclick="document.body.className=''">☀️ Claro</button>
      <button class="btn" onclick="document.body.className='sepia'">📜 Sépia</button>
      <button class="btn" onclick="document.body.className='dark'">🌙 Noturno</button>
      <button class="btn active" onclick="speakAll()">🎧 Ouvir Audiobook</button>
      <button class="btn" onclick="window.speechSynthesis && window.speechSynthesis.cancel()">⏹ Parar Áudio</button>
    </div>
  </div>
  <main>
    <header class="cover">
      <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;opacity:.8">${esc(doc.cover.badgeText || 'EDIÇÃO INTERATIVA HOT-M')}</div>
      <h1>${esc(doc.cover.title || doc.title)}</h1>
      <p style="opacity:.9">${esc(doc.cover.subtitle || '')}</p>
      <div style="font-size:12px;opacity:.8;margin-top:20px">${esc(doc.cover.authorName || doc.authorName)}</div>
    </header>
    ${chaptersHtml}
  </main>
  <script>
    function speakAll(){
      if(!window.speechSynthesis) return alert('Narração não suportada neste navegador.');
      window.speechSynthesis.cancel();
      var txt = document.querySelector('main').innerText.replace(/[#*_~]/g,' ');
      var u = new SpeechSynthesisUtterance(txt.slice(0, 14000));
      u.lang = '${esc(doc.language || 'pt-PT')}';
      window.speechSynthesis.speak(u);
    }
  </script>
</body>
</html>`;
}

export default function EbookPresentationSuite({
  doc,
  onExportFormat,
}: EbookPresentationSuiteProps) {
  const theme = getEditorialTheme(doc.themeId);
  const primary = doc.layout.customPrimaryColor || theme.palette.primary;
  const coverBg = doc.cover.backgroundColor || theme.palette.coverBg;
  const coverText = doc.cover.textColor || theme.palette.coverText;
  const accent = doc.cover.accentColor || theme.palette.accent;

  const activeSections = useMemo(
    () => doc.sections.filter((s) => s.enabled),
    [doc.sections]
  );

  const [mode, setMode] = useState<PresentationMode>('FLIPBOOK');

  // Flipbook state: page 0 = Cover + TOC, pages 1..N = chapters
  const [flipIndex, setFlipIndex] = useState(0);

  // Web Reader state
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>('LIGHT');
  const [readerFontSize, setReaderFontSize] = useState(15);
  const [readerChapterIdx, setReaderChapterIdx] = useState(0);

  // Audiobook state
  const [audioChapterIdx, setAudioChapterIdx] = useState(0);
  const [audioRate, setAudioRate] = useState(1.0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const totalFlipPages = 1 + activeSections.length;

  function handleSpeakChapter(idx: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const sec = activeSections[idx];
    if (!sec) return;

    window.speechSynthesis.cancel();
    const text = cleanSpeechText(extractSectionText(sec));
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 12000));
    utterance.lang = doc.language === 'en' ? 'en-US' : doc.language === 'es' ? 'es-ES' : doc.language === 'fr' ? 'fr-FR' : 'pt-PT';
    utterance.rate = audioRate;
    utterance.onend = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    setAudioChapterIdx(idx);
    setIsSpeaking(true);
    setIsPaused(false);
    window.speechSynthesis.speak(utterance);
  }

  function handlePauseResumeAudio() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }

  function handleStopAudio() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsPaused(false);
  }

  function handleDownloadInteractiveHtml() {
    const html = buildStandaloneHtml(doc, primary, coverBg);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc.title || 'ebook-hotm').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-interativo.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const currentFlipSection = flipIndex > 0 ? activeSections[flipIndex - 1] : null;
  const currentReaderSection = activeSections[readerChapterIdx] || activeSections[0] || null;
  const currentAudioSection = activeSections[audioChapterIdx] || activeSections[0] || null;

  return (
    <div className="rounded-2xl border-2 border-orange-500/30 bg-white dark:bg-slate-900 p-5 space-y-5 shadow-sm print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-orange-600">
            ✨ Todas as Formas de Apresentação do E-book
          </span>
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            Flipbook 3D • Audiobook Narrado • Leitor Web • Mockup 3D • Downloads
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadInteractiveHtml}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 text-white text-xs font-black shadow-xs hover:opacity-95 transition"
          >
            <Download className="w-3.5 h-3.5" /> Baixar E-book Interativo (.HTML)
          </button>
          {onExportFormat && (
            <>
              <button
                type="button"
                onClick={() => onExportFormat('pdf')}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
              >
                📕 PDF
              </button>
              <button
                type="button"
                onClick={() => onExportFormat('epub')}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
              >
                📱 EPUB
              </button>
              <button
                type="button"
                onClick={() => onExportFormat('docx')}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:border-orange-500 transition"
              >
                📝 DOCX
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode Selector Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'FLIPBOOK' as const, label: '📖 Flipbook 3D (Revista)', icon: BookOpen },
          { id: 'AUDIOBOOK' as const, label: '🎧 Audiobook Narrado', icon: Headphones },
          { id: 'WEB_READER' as const, label: '🌐 Leitor Web (Kindle)', icon: Monitor },
          { id: 'MOCKUP_3D' as const, label: '📦 Mockup 3D Multi-Tela', icon: Smartphone },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ${
              mode === tab.id
                ? 'bg-orange-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* MODE 1: FLIPBOOK 3D */}
      {mode === 'FLIPBOOK' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 rounded-2xl overflow-hidden shadow-2xl border border-white/10 min-h-[420px]">
              {/* Left Page */}
              <div
                className="p-6 sm:p-8 flex flex-col justify-between relative border-b md:border-b-0 md:border-r border-black/15"
                style={
                  flipIndex === 0
                    ? { backgroundColor: coverBg, color: coverText }
                    : { backgroundColor: '#fffdf9', color: '#0f172a' }
                }
              >
                {flipIndex === 0 ? (
                  <>
                    {doc.cover.imageUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={doc.cover.imageUrl}
                        alt={doc.cover.title}
                        className="absolute inset-0 w-full h-full object-cover opacity-25"
                      />
                    )}
                    <div className="relative z-10 text-[10px] font-black uppercase tracking-widest opacity-80">
                      {doc.cover.badgeText || 'EDIÇÃO DE LUXO HOT-M'}
                    </div>
                    <div className="relative z-10 my-auto space-y-2 py-6">
                      <div className="h-1 w-12 rounded-full" style={{ backgroundColor: accent }} />
                      <h4 className="text-2xl sm:text-3xl font-black leading-tight">
                        {doc.cover.title || doc.title}
                      </h4>
                      {doc.cover.subtitle && (
                        <p className="text-xs opacity-85 leading-relaxed">{doc.cover.subtitle}</p>
                      )}
                    </div>
                    <div className="relative z-10 text-xs font-bold opacity-80 border-t border-white/20 pt-3">
                      {doc.cover.authorName || doc.authorName}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-[380px] pr-2">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Capítulo {flipIndex} de {activeSections.length}
                    </div>
                    <h4 className="text-xl font-black" style={{ color: primary }}>
                      {currentFlipSection?.title}
                    </h4>
                    {currentFlipSection?.blocks
                      .filter((b) => b.type === 'image')
                      .slice(0, 1)
                      .map((b) =>
                        b.type === 'image' ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            key={b.id}
                            src={b.url}
                            alt={b.caption || ''}
                            className="w-full h-44 object-cover rounded-xl shadow"
                          />
                        ) : null
                      )}
                    {currentFlipSection?.blocks
                      .filter((b) => b.type === 'paragraph' || b.type === 'quote')
                      .slice(0, 2)
                      .map((b) =>
                        b.type === 'paragraph' ? (
                          <p key={b.id} className="text-xs leading-relaxed text-slate-700">
                            {b.text}
                          </p>
                        ) : b.type === 'quote' ? (
                          <blockquote
                            key={b.id}
                            className="pl-3 border-l-4 italic text-xs text-slate-600"
                            style={{ borderColor: accent }}
                          >
                            &ldquo;{b.text}&rdquo;
                          </blockquote>
                        ) : null
                      )}
                  </div>
                )}
              </div>

              {/* Right Page */}
              <div className="p-6 sm:p-8 bg-[#fcfaf5] text-slate-900 flex flex-col justify-between">
                {flipIndex === 0 ? (
                  <div className="space-y-3">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Índice Interativo
                    </div>
                    <h4 className="text-lg font-black" style={{ color: primary }}>
                      Sumário da Obra
                    </h4>
                    <ol className="space-y-2 text-xs">
                      {activeSections.map((s, i) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => setFlipIndex(i + 1)}
                            className="w-full text-left flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-orange-100/70 transition font-semibold"
                          >
                            <span className="truncate">
                              {i + 1}. {s.title}
                            </span>
                            <span className="text-[10px] text-orange-600 font-black">Abrir →</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-[380px] pr-2">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">
                      {doc.title} • Pág. {flipIndex * 2}
                    </div>
                    {currentFlipSection?.blocks
                      .filter((b) => b.type === 'paragraph' || b.type === 'heading' || b.type === 'list')
                      .slice(2, 8)
                      .map((b) => {
                        if (b.type === 'heading')
                          return (
                            <h5 key={b.id} className="text-sm font-black pt-1" style={{ color: primary }}>
                              {b.text}
                            </h5>
                          );
                        if (b.type === 'paragraph')
                          return (
                            <p key={b.id} className="text-xs leading-relaxed text-slate-700">
                              {b.text}
                            </p>
                          );
                        if (b.type === 'list')
                          return (
                            <ul key={b.id} className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                              {b.items.map((it, idx) => (
                                <li key={idx}>{it}</li>
                              ))}
                            </ul>
                          );
                        return null;
                      })}
                  </div>
                )}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Flipbook 3D HOT-M</span>
                  <span>
                    Folha {flipIndex + 1} / {totalFlipPages}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={flipIndex <= 0}
              onClick={() => setFlipIndex((v) => Math.max(0, v - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold disabled:opacity-40 hover:border-orange-500 transition"
            >
              <ChevronLeft className="w-4 h-4" /> Virar Página Anterior
            </button>
            <div className="flex-1 max-w-xs h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-orange-600 transition-all"
                style={{ width: `${Math.round(((flipIndex + 1) / totalFlipPages) * 100)}%` }}
              />
            </div>
            <button
              type="button"
              disabled={flipIndex >= totalFlipPages - 1}
              onClick={() => setFlipIndex((v) => Math.min(totalFlipPages - 1, v + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-black disabled:opacity-40 hover:bg-orange-500 transition"
            >
              Virar Próxima Página <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: AUDIOBOOK NARRADO */}
      {mode === 'AUDIOBOOK' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 space-y-4">
            <div className="flex items-center gap-3">
              {doc.cover.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={doc.cover.imageUrl}
                  alt={doc.title}
                  className="w-16 h-20 rounded-xl object-cover shadow-lg border border-white/20"
                />
              ) : (
                <div className="w-16 h-20 rounded-xl bg-orange-600 flex items-center justify-center text-2xl">
                  🎧
                </div>
              )}
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                  Audiobook Integrado
                </span>
                <h4 className="text-sm font-black truncate">{doc.cover.title || doc.title}</h4>
                <p className="text-xs text-slate-300 truncate">{currentAudioSection?.title}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleSpeakChapter(audioChapterIdx)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black transition"
              >
                <Play className="w-3.5 h-3.5" /> {isSpeaking ? 'Reiniciar Capítulo' : 'Ouvir Capítulo'}
              </button>
              {isSpeaking && (
                <>
                  <button
                    type="button"
                    onClick={handlePauseResumeAudio}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    <Pause className="w-3.5 h-3.5" /> {isPaused ? 'Retomar' : 'Pausar'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStopAudio}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-xs font-bold"
                  >
                    <Square className="w-3.5 h-3.5" /> Parar
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] pt-1">
              <span className="text-slate-400 font-bold">Velocidade:</span>
              {[0.85, 1.0, 1.25, 1.5].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAudioRate(r)}
                  className={`px-2 py-0.5 rounded font-bold ${
                    audioRate === r ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 max-h-72 overflow-y-auto">
            <div className="text-xs font-black text-slate-500 uppercase">Faixas / Capítulos</div>
            {activeSections.map((sec, idx) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSpeakChapter(idx)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition ${
                  audioChapterIdx === idx && isSpeaking
                    ? 'bg-orange-600 text-white shadow'
                    : 'bg-slate-50 dark:bg-slate-950 hover:bg-orange-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">
                  {idx + 1}. {sec.title}
                </span>
                <span className="text-[10px] shrink-0 ml-2">
                  {audioChapterIdx === idx && isSpeaking ? '🔊 A tocar...' : '▶ Ouvir'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MODE 3: WEB READER (KINDLE / APPLE BOOKS STYLE) */}
      {mode === 'WEB_READER' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReaderTheme('LIGHT')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold ${
                  readerTheme === 'LIGHT' ? 'bg-orange-600 text-white' : 'bg-white dark:bg-slate-900'
                }`}
              >
                <Sun className="w-3.5 h-3.5" /> Claro
              </button>
              <button
                type="button"
                onClick={() => setReaderTheme('SEPIA')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold ${
                  readerTheme === 'SEPIA' ? 'bg-orange-600 text-white' : 'bg-white dark:bg-slate-900'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5" /> Sépia
              </button>
              <button
                type="button"
                onClick={() => setReaderTheme('DARK')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold ${
                  readerTheme === 'DARK' ? 'bg-orange-600 text-white' : 'bg-white dark:bg-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5" /> Noturno
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReaderFontSize((s) => Math.max(12, s - 1))}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border font-bold"
              >
                A−
              </button>
              <span className="font-mono font-bold text-[11px]">{readerFontSize}px</span>
              <button
                type="button"
                onClick={() => setReaderFontSize((s) => Math.min(22, s + 1))}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border font-bold"
              >
                A+
              </button>
            </div>
          </div>

          <div
            className={`rounded-2xl p-6 sm:p-10 border transition max-h-[460px] overflow-y-auto space-y-4 ${
              readerTheme === 'DARK'
                ? 'bg-slate-950 text-slate-100 border-slate-800'
                : readerTheme === 'SEPIA'
                ? 'bg-[#f8f1e3] text-[#3b2f2f] border-amber-200'
                : 'bg-white text-slate-900 border-slate-200'
            }`}
            style={{ fontSize: `${readerFontSize}px` }}
          >
            <h4 className="text-xl font-black" style={{ color: readerTheme === 'DARK' ? '#fb923c' : primary }}>
              {readerChapterIdx + 1}. {currentReaderSection?.title}
            </h4>
            {currentReaderSection?.blocks.map((b) => {
              if (b.type === 'heading')
                return (
                  <h5 key={b.id} className="font-black text-base pt-2">
                    {b.text}
                  </h5>
                );
              if (b.type === 'paragraph')
                return (
                  <p key={b.id} className="leading-relaxed">
                    {b.text}
                  </p>
                );
              if (b.type === 'quote')
                return (
                  <blockquote key={b.id} className="pl-4 border-l-4 italic opacity-85" style={{ borderColor: accent }}>
                    &ldquo;{b.text}&rdquo;
                  </blockquote>
                );
              if (b.type === 'image')
                return (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img key={b.id} src={b.url} alt={b.caption || ''} className="max-w-md mx-auto rounded-xl shadow" />
                );
              return null;
            })}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={readerChapterIdx <= 0}
              onClick={() => setReaderChapterIdx((v) => Math.max(0, v - 1))}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold disabled:opacity-40"
            >
              ← Capítulo Anterior
            </button>
            <span className="text-xs font-bold text-slate-500">
              Capítulo {readerChapterIdx + 1} de {activeSections.length}
            </span>
            <button
              type="button"
              disabled={readerChapterIdx >= activeSections.length - 1}
              onClick={() => setReaderChapterIdx((v) => Math.min(activeSections.length - 1, v + 1))}
              className="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-black disabled:opacity-40"
            >
              Próximo Capítulo →
            </button>
          </div>
        </div>
      )}

      {/* MODE 4: MOCKUP 3D MULTI-DISPOSITIVO */}
      {mode === 'MOCKUP_3D' && (
        <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-orange-950/60 p-6 sm:p-10 text-white">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center justify-items-center">
            {/* 1. Livro Capa Dura 3D */}
            <div className="flex flex-col items-center gap-3">
              <div
                className="w-44 h-64 rounded-r-xl rounded-l-sm shadow-2xl relative overflow-hidden p-4 flex flex-col justify-between border-l-8 border-black/40 transform -rotate-3 hover:rotate-0 transition duration-300"
                style={{ backgroundColor: coverBg, color: coverText }}
              >
                {doc.cover.imageUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={doc.cover.imageUrl}
                    alt={doc.cover.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-30"
                  />
                )}
                <span className="relative z-10 text-[8px] font-black uppercase tracking-widest opacity-80">
                  {doc.cover.badgeText || 'EDIÇÃO PREMIUM'}
                </span>
                <div className="relative z-10 my-auto space-y-1">
                  <div className="h-0.5 w-8" style={{ backgroundColor: accent }} />
                  <div className="text-sm font-black leading-tight line-clamp-3">
                    {doc.cover.title || doc.title}
                  </div>
                </div>
                <span className="relative z-10 text-[9px] font-bold opacity-80 truncate">
                  {doc.cover.authorName || doc.authorName}
                </span>
              </div>
              <span className="text-xs font-bold text-amber-300">📕 Livro Físico 3D</span>
            </div>

            {/* 2. Tablet / iPad */}
            <div className="flex flex-col items-center gap-3">
              <div className="w-56 h-40 rounded-2xl bg-slate-950 p-2 border-4 border-slate-700 shadow-2xl overflow-hidden">
                <div
                  className="w-full h-full rounded-lg p-3 flex flex-col justify-between relative overflow-hidden"
                  style={{ backgroundColor: coverBg, color: coverText }}
                >
                  {doc.cover.imageUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={doc.cover.imageUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                  )}
                  <div className="relative z-10 text-[9px] font-black uppercase">Tablet / PDF HD</div>
                  <div className="relative z-10 text-xs font-black leading-snug line-clamp-2">
                    {doc.cover.title || doc.title}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-cyan-300">💻 Tablet &amp; Computador</span>
            </div>

            {/* 3. Smartphone */}
            <div className="flex flex-col items-center gap-3">
              <div className="w-32 h-56 rounded-3xl bg-slate-950 p-2 border-4 border-slate-700 shadow-2xl overflow-hidden">
                <div
                  className="w-full h-full rounded-2xl p-3 flex flex-col justify-between relative overflow-hidden"
                  style={{ backgroundColor: coverBg, color: coverText }}
                >
                  {doc.cover.imageUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={doc.cover.imageUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                  )}
                  <div className="relative z-10 w-8 h-1 rounded-full bg-white/40 mx-auto" />
                  <div className="relative z-10 text-[11px] font-black leading-tight text-center line-clamp-3">
                    {doc.cover.title || doc.title}
                  </div>
                  <div className="relative z-10 text-[8px] text-center opacity-80">EPUB • Mobile</div>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-300">📱 Telemóvel &amp; Kindle</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
