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
      // 1. Direct-to-Supabase Signed Upload (bypasses Vercel's 4.5 MB serverless body limit — supports up to 50 MB!)
      const signRes = await fetch('/api/v1/storage/signed-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bucket,
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          size: file.size,
        }),
      });

      if (signRes.ok) {
        const signData = await signRes.json();
        const putRes = await fetch(signData.signedUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': file.type || 'application/octet-stream',
            'x-upsert': 'false',
          },
          body: file,
        });

        if (putRes.ok) {
          setUploadedFileName(signData.fileName || file.name);
          onUploaded({
            path: signData.path,
            publicUrl: signData.publicUrl ?? null,
            fileName: signData.fileName || file.name,
          });
          return;
        }
      } else if (signRes.status === 400 || signRes.status === 401) {
        const errData = await signRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Arquivo inválido para upload.');
      }

      // 2. Fallback via server route for small files (<= 4 MB)
      if (file.size > 4.2 * 1024 * 1024) {
        throw new Error(
          'Arquivo acima de 4 MB: o upload direto falhou temporariamente. Comprima o PDF ou cole um link do Google Drive abaixo.'
        );
      }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', bucket);

      const res = await fetch('/api/v1/storage/upload', {
        method: 'POST',
        body: formData,
      });

      if (res.status === 413) {
        throw new Error(
          'Arquivo demasiado grande para o limite de envio (4,5 MB). Comprima o PDF ou cole o link do Google Drive no campo abaixo.'
        );
      }

      const rawText = await res.text();
      let data: { error?: string; path?: string; publicUrl?: string | null; fileName?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error('Falha temporária no envio do arquivo. Tente novamente ou use um link do Google Drive.');
      }

      if (!res.ok || !data.path) {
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
