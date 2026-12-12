'use client';

import React, { useEffect, useState } from 'react';

interface AdminTrustSettingsPanelProps {
  onSaved?: () => void;
}

export default function AdminTrustSettingsPanel({ onSaved }: AdminTrustSettingsPanelProps) {
  const [companyName, setCompanyName] = useState('');
  const [companyNif, setCompanyNif] = useState('');
  const [companyLocation, setCompanyLocation] = useState('');
  const [supportWhatsapp, setSupportWhatsapp] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/public/trust-config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.trust) {
          setCompanyName(d.trust.companyName || '');
          setCompanyNif(d.trust.companyNif || '');
          setCompanyLocation(d.trust.companyLocation || '');
          setSupportWhatsapp(d.trust.supportWhatsapp || '');
          setSupportEmail(d.trust.supportEmail || '');
        }
      })
      .catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg(null);

    const entries = [
      {
        key: 'company_legal_name',
        value: companyName.trim(),
        description: 'Razão social oficial exibida no checkout e termos legais (EMIS/ProxyPay)',
      },
      {
        key: 'company_nif',
        value: companyNif.trim(),
        description: 'NIF corporativo exibido no rodapé legal e checkout',
      },
      {
        key: 'company_location',
        value: companyLocation.trim(),
        description: 'Sede corporativa / jurisdição legal',
      },
      {
        key: 'support_whatsapp',
        value: supportWhatsapp.trim(),
        description: 'Número oficial do botão WhatsApp no Checkout e Páginas de Venda',
      },
      {
        key: 'support_email',
        value: supportEmail.trim(),
        description: 'E-mail oficial de suporte e compliance',
      },
    ];

    try {
      for (const item of entries) {
        const res = await fetch('/api/v1/admin/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Falha ao guardar ${item.key}`);
        }
      }
      setStatusMsg('✅ Dados Corporativos & WhatsApp Oficial atualizados no Checkout!');
      if (onSaved) onSaved();
    } catch (err: unknown) {
      setStatusMsg(
        `⚠️ ${err instanceof Error ? err.message : 'Erro ao guardar configurações corporativas'}`
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="p-5 rounded-2xl bg-slate-950/70 border border-emerald-500/30 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-emerald-400">
            🏢 Identificação Corporativa &amp; WhatsApp Oficial do Checkout (Compliance EMIS / ProxyPay)
          </h3>
          <p className="text-xs text-slate-400">
            Estes dados aparecem automaticamente no botão de WhatsApp e rodapé legal de todas as páginas de venda e checkout.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-bold text-slate-300 mb-1">WhatsApp Oficial (Angola)</label>
          <input
            type="text"
            value={supportWhatsapp}
            onChange={(e) => setSupportWhatsapp(e.target.value)}
            placeholder="Ex: +244 923 000 000"
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-300 mb-1">E-mail Oficial de Suporte</label>
          <input
            type="email"
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
            placeholder="Ex: suporte@hot-m.ao"
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-300 mb-1">Razão Social / Entidade Legal</label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Ex: HOT-M Comércio Digital, Lda."
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-300 mb-1">NIF Empresarial (AGT Angola)</label>
          <input
            type="text"
            value={companyNif}
            onChange={(e) => setCompanyNif(e.target.value)}
            placeholder="Ex: 5000000000"
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block font-bold text-slate-300 mb-1">Sede / Localização Legal</label>
          <input
            type="text"
            value={companyLocation}
            onChange={(e) => setCompanyLocation(e.target.value)}
            placeholder="Ex: Talatona, Luanda, República de Angola"
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition disabled:opacity-50"
        >
          {isSaving ? 'Guardando...' : '💾 Guardar Dados Corporativos & WhatsApp'}
        </button>
      </div>
    </form>
  );
}
