import { NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { createServerSupabaseClient } from '@/core/database/supabase-server';

export interface PublicTrustConfig {
  companyName: string;
  companyNif: string;
  companyLocation: string;
  supportEmail: string;
  supportWhatsapp: string;
  guaranteeDaysDefault: number;
}

const DEFAULT_TRUST_CONFIG: PublicTrustConfig = {
  companyName: process.env.NEXT_PUBLIC_COMPANY_LEGAL_NAME || 'HOT-M Comércio Digital & Tecnologia, Lda.',
  companyNif: process.env.NEXT_PUBLIC_COMPANY_NIF || 'Registado na AGT — Luanda, Angola',
  companyLocation: process.env.NEXT_PUBLIC_COMPANY_LOCATION || 'Luanda, República de Angola',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'suporte@hot-m.ao',
  supportWhatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '+244923000000',
  guaranteeDaysDefault: 7,
};

function extractStringSetting(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
  if (raw && typeof raw === 'object' && 'value' in (raw as Record<string, unknown>)) {
    const inner = (raw as Record<string, unknown>).value;
    if (typeof inner === 'string' && inner.trim().length > 0) return inner.trim();
  }
  return fallback;
}

export async function GET() {
  try {
    let client;
    try {
      client = createAdminSupabaseClient();
    } catch {
      client = await createServerSupabaseClient();
    }

    const { data } = await client
      .from('platform_settings')
      .select('key, value')
      .in('key', [
        'company_legal_name',
        'company_nif',
        'company_location',
        'support_email',
        'support_whatsapp',
      ]);

    const map = new Map<string, unknown>();
    for (const row of data || []) {
      map.set(row.key, row.value);
    }

    const config: PublicTrustConfig = {
      companyName: extractStringSetting(map.get('company_legal_name'), DEFAULT_TRUST_CONFIG.companyName),
      companyNif: extractStringSetting(map.get('company_nif'), DEFAULT_TRUST_CONFIG.companyNif),
      companyLocation: extractStringSetting(map.get('company_location'), DEFAULT_TRUST_CONFIG.companyLocation),
      supportEmail: extractStringSetting(map.get('support_email'), DEFAULT_TRUST_CONFIG.supportEmail),
      supportWhatsapp: extractStringSetting(map.get('support_whatsapp'), DEFAULT_TRUST_CONFIG.supportWhatsapp),
      guaranteeDaysDefault: DEFAULT_TRUST_CONFIG.guaranteeDaysDefault,
    };

    return NextResponse.json({
      success: true,
      trust: config,
    });
  } catch {
    return NextResponse.json({
      success: true,
      trust: DEFAULT_TRUST_CONFIG,
    });
  }
}
