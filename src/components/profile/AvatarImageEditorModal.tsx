'use client';

import React, { useEffect, useRef, useState } from 'react';

interface AvatarImageEditorModalProps {
  initialImageUrl?: string;
  onSaved: (publicUrl: string) => void;
  onClose: () => void;
}

type FilterPreset = 'NONE' | 'STUDIO' | 'WARM' | 'BW';

const FILTER_CSS: Record<FilterPreset, string> = {
  NONE: 'none',
  STUDIO: 'contrast(1.08) brightness(1.05) saturate(1.12)',
  WARM: 'contrast(1.05) brightness(1.04) sepia(0.18) saturate(1.2)',
  BW: 'grayscale(1) contrast(1.15)',
};

export function AvatarImageEditorModal({
  initialImageUrl,
  onSaved,
  onClose,
}: AvatarImageEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [imageSrc, setImageSrc] = useState<string>(initialImageUrl || '');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [zoom, setZoom] = useState(1.15);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [filter, setFilter] = useState<FilterPreset>('NONE');
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; startOx: number; startOy: number } | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!imageSrc) {
      setImageLoaded(false);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImageLoaded(true);
    };
    img.onerror = () => {
      setImageLoaded(false);
      setError('Não foi possível carregar esta imagem. Escolha uma foto do seu dispositivo.');
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !imageLoaded) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.filter = FILTER_CSS[filter];
    ctx.translate(size / 2 + offsetX, size / 2 + offsetY);
    ctx.rotate((rotation * Math.PI) / 180);

    const baseScale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const drawW = img.naturalWidth * baseScale * zoom;
    const drawH = img.naturalHeight * baseScale * zoom;

    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }, [imageLoaded, zoom, offsetX, offsetY, rotation, filter]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Selecione uma imagem válida (JPG, PNG ou WebP).');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageSrc(reader.result);
        setZoom(1.1);
        setOffsetX(0);
        setOffsetY(0);
        setRotation(0);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imageLoaded) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOx: offsetX,
      startOy: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffsetX(Math.max(-180, Math.min(180, dragStartRef.current.startOx + dx)));
    setOffsetY(Math.max(-180, Math.min(180, dragStartRef.current.startOy + dy)));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleExportAndUpload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !imageLoaded) {
      setError('Carregue primeiro uma foto para editar.');
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      );
      if (!blob) throw new Error('Falha ao processar imagem editada.');

      const file = new File([blob], `avatar-${Date.now()}.jpg`, { type: 'image/jpeg' });
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'product_covers');

      const res = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.publicUrl) {
        throw new Error(data.error || 'Falha ao enviar foto editada.');
      }

      onSaved(data.publicUrl);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar foto de perfil.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      data-hotm-help-ui="true"
      onClick={onClose}
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-orange-600 to-amber-500 text-white flex items-center justify-between">
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider opacity-90">
              🎨 Estúdio de Foto de Perfil
            </div>
            <h3 className="text-base font-black">Recortar, Ajustar Zoom, Rodar &amp; Filtros</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 font-bold"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-bold">
              ⚠️ {error}
            </div>
          )}

          {/* Pré-visualização Circular Interactiva */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative w-56 h-56 rounded-full overflow-hidden ring-4 ring-orange-500/40 shadow-xl bg-slate-900 flex items-center justify-center">
              {imageLoaded ? (
                <canvas
                  ref={canvasRef}
                  width={400}
                  height={400}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
                />
              ) : (
                <div className="text-center p-4 space-y-2">
                  <div className="text-4xl">📸</div>
                  <p className="text-xs text-slate-400">Escolha uma foto abaixo para editar</p>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-black transition"
            >
              📁 {imageLoaded ? 'Trocar Imagem do Dispositivo' : 'Escolher Foto do Dispositivo'}
            </button>
          </div>

          {imageLoaded && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <div className="flex justify-between font-bold text-slate-600 dark:text-slate-300 mb-1">
                  <span>🔍 Zoom ({Math.round(zoom * 100)}%)</span>
                  <span className="text-[11px] text-slate-400">Arraste a foto para centrar</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-orange-600"
                />
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r - 90) % 360)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    ↺ Rodar -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    ↻ Rodar +90°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1.1);
                      setOffsetX(0);
                      setOffsetY(0);
                      setRotation(0);
                      setFilter('NONE');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Resetar
                  </button>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-600 dark:text-slate-300 mb-1.5">✨ Filtro Profissional</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'NONE' as const, label: 'Original' },
                    { id: 'STUDIO' as const, label: 'Estúdio HD' },
                    { id: 'WARM' as const, label: 'Quente' },
                    { id: 'BW' as const, label: 'Preto & Branco' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                        filter === f.id
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!imageLoaded || isUploading}
              onClick={() => void handleExportAndUpload()}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow disabled:opacity-50 transition"
            >
              {isUploading ? '⏳ A guardar foto...' : '✅ Aplicar & Guardar Foto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
