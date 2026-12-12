'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import FileDropzone from '@/components/storage/FileDropzone';

export default function UserProfilePage() {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // KYC Fields (Lei n.º 5/20 Angola)
  const [kycBiNumber, setKycBiNumber] = useState('');
  const [kycNif, setKycNif] = useState('');
  const [kycDocumentUrl, setKycDocumentUrl] = useState('');
  const [kycVerified, setKycVerified] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/v1/auth/profile');
        const data = await res.json();
        if (res.ok && data.profile) {
          setEmail(data.profile.email || '');
          setFullName(data.profile.fullName || '');
          setPhone(data.profile.phone || '');
          setAvatarUrl(data.profile.avatarUrl || '');
          setRoles(data.profile.roles || []);
          if (data.profile.kyc) {
            setKycBiNumber(data.profile.kyc.biNumber || '');
            setKycNif(data.profile.kyc.nif || '');
            setKycDocumentUrl(data.profile.kyc.documentUrl || '');
            setKycVerified(Boolean(data.profile.kyc.isVerified));
          }
        } else {
          setError(data.error || 'Erro ao carregar perfil');
        }
      } catch {
        setError('Erro de conexão ao carregar perfil');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword && newPassword !== confirmPassword) {
      setError('A nova senha e a confirmação não coincidem.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/v1/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          avatarUrl: avatarUrl.trim(),
          newPassword: newPassword.trim() || undefined,
          kycBiNumber: kycBiNumber.trim(),
          kycNif: kycNif.trim(),
          kycDocumentUrl: kycDocumentUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar perfil');

      setSuccess(`✅ ${data.message || 'Perfil atualizado com sucesso!'}`);
      if (kycBiNumber.trim() && kycNif.trim()) {
        setKycVerified(true);
      }
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar perfil');
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto p-8 text-center text-sm text-slate-500">
        Carregando dados da conta...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-orange-600 hover:underline">
            &larr; Voltar ao Painel
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black mt-1">👤 Meu Perfil, KYC &amp; Segurança</h1>
          <p className="text-xs text-slate-500">
            Atualize os seus dados públicos, verificação fiscal KYC (BI &amp; NIF para saques IBAN) e senha de acesso.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {roles.map((r) => (
            <span
              key={r}
              className="px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-black"
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      {error && <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-sm">⚠️ {error}</div>}
      {success && <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-sm">{success}</div>}

      <form
        onSubmit={handleSave}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">E-mail (Conta)</label>
            <input
              type="email"
              disabled
              value={email}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Nome Completo *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1">
            Telefone / WhatsApp (ex.: +244 923 000 000)
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+244 ..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-500">Foto de Perfil / Avatar</label>
          <FileDropzone
            bucket="product_covers"
            accept="image/*"
            label="Arraste a sua foto de perfil (JPG/PNG/WebP)"
            helperText="Máximo 5 MB"
            onUploaded={(res) => {
              if (res.publicUrl) setAvatarUrl(res.publicUrl);
            }}
          />
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="Ou cole a URL da sua foto..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-xs"
          />
        </div>

        {/* Creator & Affiliate KYC Section */}
        <div
          id="kyc"
          className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black">
                🪪 Verificação KYC do Produtor &amp; Afiliado (Lei n.º 5/20 Angola)
              </h2>
              <p className="text-xs text-slate-500">
                Obrigatório antes de solicitar saques bancários (IBAN AO06) para prevenção à fraude e conformidade EMIS/ProxyPay.
              </p>
            </div>
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-black whitespace-nowrap ${
                kycVerified
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
              }`}
            >
              {kycVerified ? '✅ KYC Verificado — Saques Liberados' : '⚠️ Pendente para Saques'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Nº do Bilhete de Identidade (BI) ou Passaporte
              </label>
              <input
                type="text"
                value={kycBiNumber}
                onChange={(e) => setKycBiNumber(e.target.value.toUpperCase())}
                placeholder="Ex: 001234567LA042"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                NIF (Número de Identificação Fiscal AGT)
              </label>
              <input
                type="text"
                value={kycNif}
                onChange={(e) => setKycNif(e.target.value.toUpperCase())}
                placeholder="Ex: 5000123456 ou Nº do BI"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-500">
              Documento Comprovativo BI / Cartão NIF (Opcional — Recomendado para Saques Acima de 500.000 Kz)
            </label>
            <FileDropzone
              bucket="product_covers"
              accept="image/*,application/pdf"
              label="Arraste foto/PDF do Bilhete de Identidade ou Certidão NIF"
              helperText="Imagem ou PDF até 5 MB"
              onUploaded={(res) => {
                if (res.publicUrl) setKycDocumentUrl(res.publicUrl);
              }}
            />
            {kycDocumentUrl && (
              <p className="text-[11px] text-emerald-600 font-semibold">
                ✓ Comprovativo anexado com sucesso
              </p>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-black">🔐 Alterar Senha (Opcional)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Nova Senha (mín. 8 caracteres)</label>
              <input
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Deixe vazio para manter a atual"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Confirmar Nova Senha</label>
              <input
                type="password"
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova senha"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold shadow transition disabled:opacity-50"
          >
            {isSaving ? 'Salvando...' : '💾 Guardar Perfil & Verificação KYC'}
          </button>

          {kycVerified && (
            <Link
              href="/dashboard/finance/withdraw"
              className="text-xs font-bold text-emerald-600 hover:underline"
            >
              Ir para Solicitação de Saques →
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}
