import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';
import { AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

export const maxDuration = 60;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-HOTM-License-Key',
};

const aiCloudRequestSchema = z.object({
  licenseKey: z.string().trim().min(6).max(80).optional(),
  prompt: z.string().trim().min(1).max(16000).optional(),
  systemPrompt: z.string().trim().max(6000).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['system', 'user', 'assistant']),
        content: z.string().min(1).max(16000),
      })
    )
    .min(1)
    .max(30)
    .optional(),
  temperature: z.number().min(0).max(1.5).optional().default(0.6),
  maxTokens: z.number().int().min(64).max(4096).optional().default(1024),
  jsonMode: z.boolean().optional().default(false),
  billingMode: z.enum(['HYBRID', 'PRODUCER', 'BUYER', 'BYOK']).optional().default('HYBRID'),
  tier: z.enum(['eco', 'pro']).optional().default('eco'),
  monthlyQuota: z.number().int().min(1).max(100000).optional().default(100),
  byokApiKey: z.string().trim().min(10).max(200).optional(),
});

// Rate limit leve em memória: máx 20 chamadas por minuto por licença
const rateWindowMap = new Map<string, { count: number; resetAt: number }>();

// Cache leve em memória (5 min, máx. 200 entradas) para prompts idênticos (custo 0 de API!)
const responseCache = new Map<string, { content: string; model: string; provider: string; expiresAt: number }>();

function getCacheKey(
  licenseKey: string,
  tier: string,
  jsonMode: boolean,
  messages: Array<{ role: string; content: string }>
): string {
  const sig = messages.map((m) => `${m.role}:${m.content}`).join('|').slice(0, 1200);
  return `${licenseKey}::${tier}::${jsonMode ? '1' : '0'}::${sig}`;
}

function checkLicenseRateLimit(licenseKey: string): boolean {
  const now = Date.now();
  const entry = rateWindowMap.get(licenseKey);
  if (!entry || entry.resetAt <= now) {
    rateWindowMap.set(licenseKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

async function callByokGroq(params: {
  apiKey: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
}): Promise<{ content: string; model: string }> {
  const model = 'llama-3.3-70b-versatile';
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: params.messages,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Falha na chave BYOK (HTTP ${res.status})`);
  }
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Resposta vazia do provedor BYOK.');
  return { content, model };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * HOT-M AI Cloud Híbrido — Endpoint universal de IA para SaaS, Sites e Agentes vendidos na HOT-M.
 * Autenticado pela chave de licença HOTM-XXXX-XXXX-XXXX.
 * Modos suportados: HYBRID (quota mensal do produtor -> carteira do comprador), PRODUCER, BUYER, BYOK.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = aiCloudRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Pedido inválido para HOT-M AI Cloud.', details: parsed.error.format() },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const headerKey = request.headers.get('x-hotm-license-key')?.trim();
    const rawKey = (parsed.data.licenseKey || headerKey || '').trim().toUpperCase();
    if (!rawKey) {
      return NextResponse.json(
        { error: 'Chave de licença (licenseKey ou cabeçalho X-HOTM-License-Key) obrigatória.' },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    if (!checkLicenseRateLimit(rawKey)) {
      return NextResponse.json(
        { error: 'Limite temporário atingido (máx. 20 chamadas/min por licença). Aguarde alguns segundos.' },
        { status: 429, headers: CORS_HEADERS }
      );
    }

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> =
      parsed.data.messages && parsed.data.messages.length > 0
        ? parsed.data.messages
        : parsed.data.prompt
        ? [
            ...(parsed.data.systemPrompt
              ? [{ role: 'system' as const, content: parsed.data.systemPrompt }]
              : []),
            { role: 'user' as const, content: parsed.data.prompt },
          ]
        : [];

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'Envie "prompt" ou "messages" para executar a IA.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const supabase = await createServerSupabaseClient();
    const db = getAdminOrFallbackClient(supabase);

    const { data: license, error: licErr } = await db
      .from('saas_licenses')
      .select('id, license_key, product_id, creator_id, buyer_id, status, expires_at, metadata')
      .eq('license_key', rawKey)
      .maybeSingle();

    if (licErr || !license) {
      return NextResponse.json(
        { error: 'Licença HOT-M não encontrada ou inválida.', code: 'LICENSE_NOT_FOUND' },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const isExpired =
      license.expires_at && new Date(String(license.expires_at)).getTime() <= Date.now();
    if (license.status !== 'ACTIVE' || isExpired) {
      return NextResponse.json(
        {
          error: isExpired
            ? 'Licença expirada. Renove na HOT-M para continuar a usar a IA.'
            : `Licença ${license.status}. Acesso à IA bloqueado automaticamente.`,
          code: 'LICENSE_INACTIVE',
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
    const meta =
      license.metadata && typeof license.metadata === 'object'
        ? (license.metadata as Record<string, unknown>)
        : {};
    const prevCloud =
      meta.aiCloud && typeof meta.aiCloud === 'object'
        ? (meta.aiCloud as { month?: string; usedThisMonth?: number; totalCalls?: number })
        : {};
    const usedThisMonth = prevCloud.month === currentMonth ? Number(prevCloud.usedThisMonth || 0) : 0;
    const totalCalls = Number(prevCloud.totalCalls || 0);
    const monthlyQuota = parsed.data.monthlyQuota;
    const billingMode = parsed.data.billingMode;

    // 1. Modo BYOK (Chave própria do cliente — 0 créditos HOT-M)
    if (billingMode === 'BYOK' || parsed.data.byokApiKey) {
      if (!parsed.data.byokApiKey) {
        return NextResponse.json(
          { error: 'Informe byokApiKey para usar o modo BYOK.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      const byokResult = await callByokGroq({
        apiKey: parsed.data.byokApiKey,
        messages,
        temperature: parsed.data.temperature,
        maxTokens: parsed.data.maxTokens,
        jsonMode: parsed.data.jsonMode,
      });
      return NextResponse.json(
        {
          success: true,
          content: byokResult.content,
          model: byokResult.model,
          billing: {
            mode: 'BYOK',
            billedTo: 'BYOK_KEY',
            usedThisMonth,
            monthlyQuota,
            remainingQuota: Math.max(0, monthlyQuota - usedThisMonth),
          },
        },
        { headers: CORS_HEADERS }
      );
    }

    // 2. Determinar pagador no Modelo Híbrido (Produtor vs Comprador)
    let billedTo: 'PRODUCER' | 'BUYER' = 'PRODUCER';
    let payerUserId: string = String(license.creator_id);

    if (billingMode === 'BUYER') {
      if (!license.buyer_id) {
        return NextResponse.json(
          {
            error:
              'Esta licença manual não tem comprador associado para débito direto. Use modo HYBRID ou PRODUCER.',
            code: 'NO_BUYER_WALLET',
          },
          { status: 402, headers: CORS_HEADERS }
        );
      }
      billedTo = 'BUYER';
      payerUserId = String(license.buyer_id);
    } else if (billingMode === 'HYBRID' && usedThisMonth >= monthlyQuota) {
      if (license.buyer_id) {
        billedTo = 'BUYER';
        payerUserId = String(license.buyer_id);
      } else {
        return NextResponse.json(
          {
            error: `Quota mensal da licença (${monthlyQuota} chamadas) atingida. Recarregue créditos na HOT-M ou aumente a quota.`,
            code: 'QUOTA_EXCEEDED',
            rechargeUrl: '/dashboard/billing',
          },
          { status: 402, headers: CORS_HEADERS }
        );
      }
    }

    // 3. Verificar saldo do pagador (1 crédito por chamada AI Cloud)
    const wallet = await AiCreditsService.getWallet(db, payerUserId);
    if (!wallet.isUnlimited && wallet.balanceCredits < 1) {
      return NextResponse.json(
        {
          error:
            billedTo === 'BUYER'
              ? 'Créditos IA do comprador esgotados. Recarregue em Kwanzas na HOT-M (/dashboard/billing).'
              : 'Créditos IA do produtor insuficientes. Recarregue em Kwanzas na HOT-M (/dashboard/billing).',
          code: 'INSUFFICIENT_CREDITS',
          billedTo,
          rechargeUrl: '/dashboard/billing',
        },
        { status: 402, headers: CORS_HEADERS }
      );
    }

    // 3.5 Verificar cache rápido em memória (respostas idênticas nos últimos 5 min = custo 0!)
    const tier = parsed.data.tier;
    const cacheKey = getCacheKey(rawKey, tier, parsed.data.jsonMode, messages);
    const cachedHit = responseCache.get(cacheKey);
    if (cachedHit && cachedHit.expiresAt > Date.now()) {
      return NextResponse.json(
        {
          success: true,
          content: cachedHit.content,
          model: cachedHit.model,
          provider: cachedHit.provider,
          cached: true,
          billing: {
            mode: billingMode,
            tier,
            billedTo: 'CACHE_FREE',
            usedThisMonth,
            monthlyQuota,
            remainingQuota: Math.max(0, monthlyQuota - usedThisMonth),
          },
        },
        { headers: CORS_HEADERS }
      );
    }

    // 4. Executar IA via motor multi-modelo HOT-M (eco = 8b-instant 10x mais barato; pro = 70b)
    const preferredModel = tier === 'pro' ? 'llama-3.3-70b-versatile' : 'llama-3.1-8b-instant';
    const aiRes = await callGroqChatWithFailover({
      messages,
      temperature: parsed.data.temperature,
      maxTokens: parsed.data.maxTokens,
      jsonMode: parsed.data.jsonMode,
      preferredModel,
    });

    if (!aiRes?.content) {
      return NextResponse.json(
        { error: 'Motor HOT-M AI Cloud temporariamente indisponível. Tente novamente em instantes.' },
        { status: 503, headers: CORS_HEADERS }
      );
    }

    // Guarda em cache (TTL 5 min) para economizar tokens em chamadas repetidas
    if (responseCache.size >= 200) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(cacheKey, {
      content: aiRes.content,
      model: aiRes.modelUsed,
      provider: aiRes.providerUsed || 'GROQ',
      expiresAt: Date.now() + 5 * 60_000,
    });

    // 5. Debitar 1 crédito (se não for ilimitado) e atualizar contador mensal na licença
    if (!wallet.isUnlimited) {
      try {
        await db
          .from('ai_credit_wallets')
          .update({
            balance_credits: Math.max(0, wallet.balanceCredits - 1),
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', payerUserId);
      } catch {
        // Não bloqueia resposta já gerada
      }
    }

    const nextUsed = usedThisMonth + 1;
    try {
      await db
        .from('saas_licenses')
        .update({
          metadata: {
            ...meta,
            aiCloud: {
              month: currentMonth,
              usedThisMonth: nextUsed,
              totalCalls: totalCalls + 1,
              lastBilledTo: billedTo,
              lastUsedAt: new Date().toISOString(),
            },
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', license.id);
    } catch {
      // Telemetria best-effort
    }

    return NextResponse.json(
      {
        success: true,
        content: aiRes.content,
        model: aiRes.modelUsed,
        provider: aiRes.providerUsed || 'GROQ',
        billing: {
          mode: billingMode,
          billedTo,
          usedThisMonth: nextUsed,
          monthlyQuota,
          remainingQuota: Math.max(0, monthlyQuota - nextUsed),
        },
      },
      { headers: CORS_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro interno no HOT-M AI Cloud.';
    return NextResponse.json({ error: message }, { status: 500, headers: CORS_HEADERS });
  }
}
