'use client';

import React, { useRef, useState } from 'react';

interface FileDropzoneProps {
  bucket: 'product_covers' | 'digital_assets';
  label: string;
  helperText: string;
  accept?: string;
  onUploaded: (result: { path: string; publicUrl: string | null; fileName: string }) => void;
}

export default function FileDropzone({
  bucket,
  label,
  helperText,
  accept,
  onUploaded,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function processFile(file: File) {
    setIsUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', bucket);

      const res = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha no upload do arquivo.');
      }

      setUploadedFileName(data.fileName || file.name);
      onUploaded({
        path: data.path,
        publicUrl: data.publicUrl ?? null,
        fileName: data.fileName || file.name,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo.');
    } finally {
      setIsUploading(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  return (
    <div className="space-y-1.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition ${
          isDragging
            ? 'border-orange-500 bg-orange-50/60 dark:bg-orange-950/30'
            : 'border-slate-300 dark:border-slate-700 hover:border-orange-400 bg-slate-50/50 dark:bg-slate-900/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFileSelect}
          className="hidden"
        />

        {isUploading ? (
          <p className="text-xs font-bold text-orange-600 animate-pulse">
            ⏳ Enviando arquivo com segurança...
          </p>
        ) : uploadedFileName ? (
          <div className="space-y-1">
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              ✅ Arquivo enviado: {uploadedFileName}
            </p>
            <p className="text-[11px] text-slate-400">Clique ou arraste outro arquivo para substituir</p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              📤 {label}
            </p>
            <p className="text-[11px] text-slate-500">{helperText}</p>
          </div>
        )}
      </div>

      {error && <p className="text-xs text-red-500 font-medium">⚠️ {error}</p>}
    </div>
  );
}
