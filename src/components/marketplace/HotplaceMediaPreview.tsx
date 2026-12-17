'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  UX_PREFS_EVENT,
  loadUxPreferences,
  type HotmUxPreferences,
} from '@/lib/ux-preferences';

export function isVideoMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.trim().toLowerCase();
  if (!clean) return false;
  if (clean.startsWith('data:video/')) return true;
  const withoutQuery = clean.split('?')[0]?.split('#')[0] || clean;
  return /\.(mp4|webm|mov|m4v|ogv)$/i.test(withoutQuery);
}

interface HotplaceMediaPreviewProps {
  coverImageUrl?: string | null;
  previewVideoUrl?: string | null;
  alt?: string;
  /** Maximum seconds for automatic short preview loop on Hotplace cards */
  maxPreviewSeconds?: number;
  className?: string;
}

/**
 * Renders either a crisp cover image OR an automatic short-loop preview video
 * (autoplay muted when visible in viewport via IntersectionObserver, 8s loop + audio toggle).
 */
export function HotplaceMediaPreview({
  coverImageUrl,
  previewVideoUrl,
  alt = '',
  maxPreviewSeconds = 8,
  className = 'absolute inset-0 w-full h-full object-cover',
}: HotplaceMediaPreviewProps) {
  const videoSrc =
    previewVideoUrl && isVideoMediaUrl(previewVideoUrl)
      ? previewVideoUrl
      : coverImageUrl && isVideoMediaUrl(coverImageUrl)
      ? coverImageUrl
      : null;

  const posterImg =
    coverImageUrl && !isVideoMediaUrl(coverImageUrl) ? coverImageUrl : undefined;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [progressPct, setProgressPct] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);

  useEffect(() => {
    setDataSaver(loadUxPreferences().dataSaverEnabled);
    const onPrefChange = (e: Event) => {
      const custom = e as CustomEvent<HotmUxPreferences>;
      setDataSaver(
        custom.detail ? custom.detail.dataSaverEnabled : loadUxPreferences().dataSaverEnabled
      );
    };
    window.addEventListener(UX_PREFS_EVENT, onPrefChange);
    return () => window.removeEventListener(UX_PREFS_EVENT, onPrefChange);
  }, []);

  // Autoplay only when visible in viewport to keep Hotplace smooth & lightweight
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoSrc || videoFailed || dataSaver) return;

    if (typeof IntersectionObserver === 'undefined') {
      void el.play().catch(() => {});
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          void el.play().catch(() => {});
        } else {
          el.pause();
        }
      },
      { threshold: 0.35 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [videoSrc, videoFailed, dataSaver]);

  if (videoSrc && !videoFailed && !dataSaver) {
    return (
      <>
        <video
          ref={videoRef}
          src={videoSrc}
          poster={posterImg}
          muted={isMuted}
          playsInline
          autoPlay
          loop
          preload="metadata"
          onError={() => setVideoFailed(true)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            const cap =
              Number.isFinite(v.duration) && v.duration > 0
                ? Math.min(v.duration, maxPreviewSeconds)
                : maxPreviewSeconds;
            if (v.currentTime >= cap) {
              v.currentTime = 0;
            }
            setProgressPct(Math.min(100, (v.currentTime / Math.max(1, cap)) * 100));
          }}
          className={className}
        />

        {/* Short Preview Badge + Sound Toggle */}
        <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-black backdrop-blur-sm">
            ▶ {maxPreviewSeconds}s
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsMuted((prev) => !prev);
            }}
            className="w-6 h-6 rounded-full bg-black/75 hover:bg-orange-600 text-white text-[11px] flex items-center justify-center backdrop-blur-sm transition"
            title={isMuted ? 'Ativar som do preview' : 'Silenciar preview'}
          >
            {isMuted ? '🔇' : '🔊'}
          </button>
        </div>

        {/* Live Short-Loop Progress Bar */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/40 z-20">
          <div
            className="h-full bg-orange-500 transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </>
    );
  }

  if (!posterImg) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={posterImg}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={(e) => {
        e.currentTarget.style.display = 'none';
      }}
      className={className}
    />
  );
}
