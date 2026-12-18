'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export interface ActiveAdBanner {
  id: string;
  sponsor_name: string;
  title: string;
  subtitle?: string | null;
  badge_text: string;
  cta_label: string;
  target_url: string;
  image_url?: string | null;
  bg_theme: 'ORANGE' | 'EMERALD' | 'INDIGO' | 'AMBER' | 'SLATE';
  placement: 'HOTPLACE_HERO' | 'LIBRARY_BANNER' | 'DASHBOARD_PARTNER';
}

const THEME_CLASSES: Record<ActiveAdBanner['bg_theme'], string> = {
  ORANGE: 'from-orange-600 via-orange-500 to-amber-500 text-white border-orange-400/40',
  EMERALD: 'from-emerald-600 via-teal-600 to-cyan-600 text-white border-emerald-400/40',
  INDIGO: 'from-indigo-700 via-violet-600 to-purple-600 text-white border-indigo-400/40',
  AMBER: 'from-amber-500 via-orange-500 to-rose-500 text-white border-amber-300/40',
  SLATE: 'from-slate-900 via-slate-800 to-slate-900 text-white border-slate-700',
};

export function HotmSponsoredBanner({
  placement,
  compact = false,
  className = '',
}: {
  placement: 'HOTPLACE_HERO' | 'LIBRARY_BANNER' | 'DASHBOARD_PARTNER';
  compact?: boolean;
  className?: string;
}) {
  const [ads, setAds] = useState<ActiveAdBanner[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const trackedImpressionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/v1/ads/active?placement=${encodeURIComponent(placement)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.ads)) {
          setAds(data.ads);
          setActiveIdx(0);
        }
      })
      .catch(() => {
        // Falha silenciosa: nunca bloquear o carregamento da página principal
      });
    return () => {
      cancelled = true;
    };
  }, [placement]);

  useEffect(() => {
    if (ads.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % ads.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [ads.length]);

  const currentAd = ads[activeIdx];

  useEffect(() => {
    if (!currentAd?.id) return;
    if (trackedImpressionsRef.current.has(currentAd.id)) return;
    trackedImpressionsRef.current.add(currentAd.id);

    fetch(`/api/v1/ads/${currentAd.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'IMPRESSION' }),
    }).catch(() => {});
  }, [currentAd?.id]);

  if (!currentAd) return null;

  const isExternal = currentAd.target_url.startsWith('http://') || currentAd.target_url.startsWith('https://');
  const themeClass = THEME_CLASSES[currentAd.bg_theme] || THEME_CLASSES.ORANGE;

  const handleTrackClick = () => {
    fetch(`/api/v1/ads/${currentAd.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'CLICK' }),
      keepalive: true,
    }).catch(() => {});
  };

  return (
    <section
      aria-label="Destaque patrocinado HOT-M Ads"
      className={`relative overflow-hidden rounded-2xl border bg-gradient-to-r shadow-lg ${themeClass} ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      } ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {currentAd.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentAd.image_url}
              alt={currentAd.sponsor_name}
              loading="lazy"
              decoding="async"
              className={`${
                compact ? 'w-14 h-14' : 'w-16 h-16 sm:w-20 sm:h-20'
              } rounded-xl object-cover shrink-0 border border-white/25 bg-white/10 shadow-md`}
            />
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-black/25 text-white backdrop-blur-xs">
                📣 {currentAd.badge_text || 'PATROCINADO'}
              </span>
              <span className="text-[11px] font-bold text-white/85 truncate">
                {currentAd.sponsor_name}
              </span>
            </div>
            <h2 className={`${compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'} font-black leading-tight`}>
              {currentAd.title}
            </h2>
            {currentAd.subtitle && (
              <p className="text-xs sm:text-sm text-white/90 line-clamp-2 max-w-2xl">
                {currentAd.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isExternal ? (
            <a
              href={currentAd.target_url}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={handleTrackClick}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs sm:text-sm font-black shadow-md transition whitespace-nowrap"
            >
              {currentAd.cta_label || 'Saber Mais'} →
            </a>
          ) : (
            <Link
              href={currentAd.target_url}
              onClick={handleTrackClick}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs sm:text-sm font-black shadow-md transition whitespace-nowrap"
            >
              {currentAd.cta_label || 'Saber Mais'} →
            </Link>
          )}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2 text-[10px] text-white/80">
        <div className="flex items-center gap-2">
          <span>HOT-M Ads • Publicidade Oficial</span>
          {ads.length > 1 && (
            <div className="flex items-center gap-1 ml-1">
              {ads.map((ad, idx) => (
                <button
                  key={ad.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`Ver anúncio ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === activeIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
        <Link
          href="/dashboard/support"
          className="font-bold underline decoration-white/40 hover:text-white transition"
        >
          Anunciar na HOT-M
        </Link>
      </div>
    </section>
  );
}
