'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import FileDropzone from '@/components/storage/FileDropzone';
import { AvatarImageEditorModal } from '@/components/profile/AvatarImageEditorModal';
import {
  NEURAL_VOICE_PRESETS,
  savePreferredHotmVoiceId,
} from '@/modules/whiteboard-studio/audio-engine';

const LUSOPHONE_VOICES = NEURAL_VOICE_PRESETS.filter(
  (v) => v.group === 'ANGOLA' || v.group === 'PORTUGAL' || v.group === 'BRASIL'
);

export default function UserProfilePage() {
  const [userId, setUserId] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Dados Profissionais
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [location, setLocation] = useState('');
  const [country, setCountry] = useState('Angola');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [instagram, setInstagram] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [youtube, setYoutube] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [preferredVoiceId, setPreferredVoiceId] = useState('ao-duarte');

  // Editor de Foto Modal
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);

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
          setUserId(data.profile.id || '');
          setEmail(data.profile.email || '');
          setFullName(data.profile.fullName || '');
          setPhone(data.profile.phone || '');
          setAvatarUrl(data.profile.avatarUrl || '');
          setRoles(data.profile.roles || []);
          if (data.profile.professional) {
            const p = data.profile.professional;
            setHeadline(p.headline || '');
            setBio(p.bio || '');
            setCompanyName(p.companyName || '');
            setSpecialty(p.specialty || '');
            setLocation(p.location || '');
            setCountry(p.country || 'Angola');
            setWebsiteUrl(p.websiteUrl || '');
            setInstagram(p.instagram || '');
            setLinkedin(p.linkedin || '');
            setYoutube(p.youtube || '');
            setTiktok(p.tiktok || '');
            if (p.preferredVoiceId) {
              setPreferredVoiceId(p.preferredVoiceId);
              savePreferredHotmVoiceId(p.preferredVoiceId);
            }
          }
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

  const completeness = useMemo(() => {
    const checks = [
      Boolean(fullName.trim()),
      Boolean(avatarUrl.trim()),
      Boolean(phone.trim()),
      Boolean(headline.trim()),
      Boolean(bio.trim().length >= 20),
      Boolean(specialty.trim()),
      Boolean(location.trim()),
      Boolean(instagram.trim() || websiteUrl.trim() || linkedin.trim() || youtube.trim()),
      Boolean(kycVerified),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [fullName, avatarUrl, phone, headline, bio, specialty, location, instagram, websiteUrl, linkedin, youtube, kycVerified]);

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
      savePreferredHotmVoiceId(preferredVoiceId);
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
          headline: headline.trim(),
          bio: bio.trim(),
          companyName: companyName.trim(),
          specialty: specialty.trim(),
          location: location.trim(),
          country: country.trim(),
          websiteUrl: websiteUrl.trim(),
          instagram: instagram.trim(),
          linkedin: linkedin.trim(),
          youtube: youtube.trim(),
          tiktok: tiktok.trim(),
          preferredVoiceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar perfil');

      setSuccess(`✅ ${data.message || 'Perfil profissional atualizado com sucesso!'}`);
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
      <div className="max-w-4xl mx-auto p-8 text-center text-sm text-slate-500">
        Carregando dados do seu perfil profissional...
      </div>
    );
  }

  const initials = (fullName || email || 'H')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-start sm:items-center justify-between flex-wrap gap-3 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <Link href="/dashboard" className="text-xs font-bold text-orange-600 hover:underline">
            &larr; Voltar ao Painel
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black mt-1">👤 Perfil Profissional, KYC &amp; Segurança</h1>
          <p className="text-xs text-slate-500">
            Personalize a sua foto com editor integrado, biografia, redes sociais, voz HD preferida e verificação KYC.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {userId && (
            <Link
              href={`/creator/${userId}`}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-orange-600 hover:opacity-90 text-white text-xs font-black shadow transition"
            >
              🏪 Ver Minha Loja (Link da Bio)
            </Link>
          )}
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

      {/* Barra de Completude do Perfil */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-slate-700 dark:text-slate-200">
            ✨ Força do Perfil Profissional
          </span>
          <span className={completeness >= 80 ? 'text-emerald-600 font-black' : 'text-orange-600 font-black'}>
            {completeness}% completo
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-orange-600 via-amber-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${Math.max(8, completeness)}%` }}
          />
        </div>
      </div>

      {error && <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-sm">⚠️ {error}</div>}
      {success && <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-sm">{success}</div>}

      <form
        onSubmit={handleSave}
        className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-7"
      >
        {/* 1. Foto de Perfil + Editor de Imagem Integrado */}
        <div className="flex flex-col sm:flex-row items-center gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="relative w-24 h-24 rounded-full overflow-hidden ring-4 ring-orange-500/30 bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shrink-0 shadow-lg">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt={fullName || 'Avatar'} className="w-full h-full object-cover" />
            ) : (
              <span className="text-2xl font-black text-white">{initials}</span>
            )}
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              📸 Foto de Perfil Profissional
            </h2>
            <p className="text-xs text-slate-500">
              Use o editor integrado para recortar em círculo, ajustar zoom, rodar e aplicar filtros de estúdio.
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setAvatarEditorOpen(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-black shadow transition"
              >
                🎨 Abrir Editor de Imagem (Recortar &amp; Filtros)
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-500 hover:text-rose-600"
                >
                  Remover Foto
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 2. Identidade Profissional & Biografia */}
        <div className="space-y-4">
          <h2 className="text-sm font-black">💼 Identidade Profissional &amp; Biografia</h2>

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
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Título Profissional / Headline
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Ex: Mentor de Negócios Digitais & Especialista em IA"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Empresa / Marca / Academia
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex: Academia Digital Luanda"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Área de Especialidade / Nicho
              </label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                <option value="">Selecionar especialidade...</option>
                <option value="Marketing & Vendas">Marketing &amp; Vendas</option>
                <option value="Negócios & Empreendedorismo">Negócios &amp; Empreendedorismo</option>
                <option value="Finanças & Investimentos">Finanças &amp; Investimentos</option>
                <option value="Tecnologia & Inteligência Artificial">Tecnologia &amp; Inteligência Artificial</option>
                <option value="Educação & Idiomas">Educação &amp; Idiomas</option>
                <option value="Design, Vídeo & Criatividade">Design, Vídeo &amp; Criatividade</option>
                <option value="Saúde, Bem-Estar & Gastronomia">Saúde, Bem-Estar &amp; Gastronomia</option>
                <option value="Direito, Contabilidade & Gestão">Direito, Contabilidade &amp; Gestão</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Telefone / WhatsApp Business
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Cidade / Província</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex: Luanda, Benguela, Huambo, Lisboa..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">País</label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                <option value="Angola">🇦🇴 Angola</option>
                <option value="Portugal">🇵🇹 Portugal</option>
                <option value="Brasil">🇧🇷 Brasil</option>
                <option value="Moçambique">🇲🇿 Moçambique</option>
                <option value="Cabo Verde">🇨🇻 Cabo Verde</option>
                <option value="Outro">🌍 Outro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Biografia Profissional (exibida aos alunos e na sua Loja Pessoal)
            </label>
            <textarea
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Conte a sua experiência, resultados alcançados e como os seus cursos ou produtos transformam a vida dos clientes..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        {/* 3. Redes Sociais, Portfólio & Voz HD Preferida */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-black">🌐 Redes Sociais, Portfólio &amp; Voz HD Preferida</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Website / Portfólio</label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://seusite.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Instagram (@utilizador)</label>
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@sua_marca"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">LinkedIn</label>
              <input
                type="text"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                placeholder="linkedin.com/in/seu-perfil"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">YouTube / TikTok</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={youtube}
                  onChange={(e) => setYoutube(e.target.value)}
                  placeholder="YouTube (@canal)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-xs"
                />
                <input
                  type="text"
                  value={tiktok}
                  onChange={(e) => setTiktok(e.target.value)}
                  placeholder="TikTok (@perfil)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              🎙️ Voz de Áudio HD Preferida na HOT-M (Estúdio IA &amp; Aulas Narradas)
            </label>
            <select
              value={preferredVoiceId}
              onChange={(e) => {
                setPreferredVoiceId(e.target.value);
                savePreferredHotmVoiceId(e.target.value);
              }}
              className="w-full rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50/40 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-bold"
            >
              {LUSOPHONE_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4. Creator & Affiliate KYC Section */}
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

        {/* 5. Alterar Senha */}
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
            className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-black shadow transition disabled:opacity-50"
          >
            {isSaving ? 'Salvando...' : '💾 Guardar Perfil Profissional & KYC'}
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

      {avatarEditorOpen && (
        <AvatarImageEditorModal
          initialImageUrl={avatarUrl || undefined}
          onSaved={(url) => {
            setAvatarUrl(url);
            setSuccess('🎨 Foto editada com sucesso! Clique em "Guardar Perfil Profissional" para confirmar.');
          }}
          onClose={() => setAvatarEditorOpen(false)}
        />
      )}
    </div>
  );
}
