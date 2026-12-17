'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';

interface CertificateData {
  verificationCode: string;
  studentName: string;
  courseTitle: string;
  creatorName: string;
  workloadHours: number;
  issuedAt: string;
}

export default function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [cert, setCert] = useState<CertificateData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/v1/certificates/verify/${encodeURIComponent(code)}`);
        const data = await res.json();
        if (res.ok && data.certificate) {
          setCert(data.certificate);
        } else {
          setError(data.error || 'Certificado não encontrado.');
        }
      } catch {
        setError('Erro ao verificar autenticidade do certificado.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [code]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <p className="text-sm text-slate-500 animate-pulse">Verificando autenticidade do certificado...</p>
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <span className="text-4xl">❌</span>
        <h1 className="text-xl font-black text-red-600">Certificado Não Encontrado</h1>
        <p className="text-sm text-slate-500 max-w-md">{error}</p>
        <Link href="/marketplace" className="text-xs font-bold text-orange-600 hover:underline">
          Ir para o Hotplace HOT-M &rarr;
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Ações (ocultas na impressão) */}
        <div className="flex items-center justify-between print:hidden">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-700">
            ✅ Certificado Autêntico Verificado
          </span>
          <button
            onClick={() => window.print()}
            className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-md transition"
          >
            🖨️ Imprimir / Salvar em PDF
          </button>
        </div>

        {/* Diploma Oficial */}
        <div className="bg-white text-slate-900 rounded-3xl border-8 border-double border-amber-500/80 shadow-2xl p-10 sm:p-16 text-center space-y-8 relative overflow-hidden">
          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-600">
              HOT-M &bull; República de Angola
            </p>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900">
              CERTIFICADO DE CONCLUSÃO
            </h1>
          </div>

          <p className="text-sm sm:text-base text-slate-600">Certificamos para os devidos fins que</p>

          <div className="py-2 border-b-2 border-amber-400/60 max-w-xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900">{cert.studentName}</h2>
          </div>

          <p className="text-sm sm:text-base text-slate-700 max-w-2xl mx-auto leading-relaxed">
            concluiu com êxito 100% da carga horária estimada em{' '}
            <strong>{cert.workloadHours} horas</strong> do curso online{' '}
            <strong className="text-orange-700">&quot;{cert.courseTitle}&quot;</strong>, ministrado por{' '}
            <strong>{cert.creatorName}</strong> na plataforma oficial <strong>HOT-M</strong>.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200 text-xs text-slate-600">
            <div>
              <span className="block font-bold text-slate-900 text-sm">
                {new Date(cert.issuedAt).toLocaleDateString('pt-AO')}
              </span>
              <span>Data de Emissão</span>
            </div>
            <div>
              <span className="block font-black text-amber-600 text-sm">🎓 SELO OFICIAL HOT-M</span>
              <span>Autenticidade Garantida</span>
            </div>
            <div className="flex flex-col items-center justify-center gap-1.5">
              {/* #17 QR Code oficial de verificação no Diploma PDF */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&margin=4&data=${encodeURIComponent(
                  `https://hot-m.vercel.app/verify/${cert.verificationCode}`
                )}`}
                alt={`QR Code de verificação ${cert.verificationCode}`}
                className="w-20 h-20 rounded-lg border border-slate-200 p-1 bg-white"
              />
              <span className="block font-mono font-black text-slate-900 text-xs">
                {cert.verificationCode}
              </span>
              <span className="text-[10px]">Verifique com QR Code</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
