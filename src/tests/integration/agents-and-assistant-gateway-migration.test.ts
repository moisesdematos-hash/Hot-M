import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AiCoreError } from '@/modules/ai-core';

const mockGetUser = vi.fn();
const mockGetCurrentSession = vi.fn();
const mockGatewayExecute = vi.fn();
const mockGroqFallback = vi.fn();

const chainableMock = () => {
  const obj: Record<string, unknown> = {
    select: () => obj,
    eq: () => obj,
    in: () => obj,
    gte: () => obj,
    order: () => obj,
    limit: () => obj,
    maybeSingle: async () => ({ data: null, error: null }),
    single: async () => ({ data: null, error: null }),
    insert: () => obj,
    then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
  };
  return obj;
};

const mockSupabaseClient = {
  auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
  from: () => chainableMock(),
};

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => mockSupabaseClient),
}));

vi.mock('@/core/database/supabase-admin', () => ({
  getAdminOrFallbackClient: vi.fn(() => mockSupabaseClient),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    getCurrentSession: (...args: unknown[]) => mockGetCurrentSession(...args),
  })),
}));

vi.mock('@/core/security/rate-limiter', () => ({
  checkRateLimit: vi.fn(() => ({ allowed: true, remaining: 10, retryAfterSeconds: 0 })),
  rateLimitExceededResponse: vi.fn(),
}));

vi.mock('@/core/ai/groq-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/ai/groq-client')>();
  return {
    ...actual,
    callGroqChatWithFailover: (...args: unknown[]) => mockGroqFallback(...args),
  };
});

vi.mock('@/modules/ai-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/ai-core')>();
  return {
    ...actual,
    AiCoreGateway: {
      ...actual.AiCoreGateway,
      execute: (...args: unknown[]) => mockGatewayExecute(...args),
    },
  };
});

import { POST as agentsRunPOST } from '@/app/api/v1/agents/run/route';
import { POST as assistantChatPOST } from '@/app/api/v1/assistant/chat/route';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';

function makeAgentReq(body: unknown) {
  return new Request('http://localhost:2009/api/v1/agents/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function makeChatReq(body: unknown) {
  return new Request('http://localhost:2009/api/v1/assistant/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Lote Q — POST /api/v1/agents/run + POST /api/v1/assistant/chat -> AiCoreGateway', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: CREATOR_ID } } });
    mockGetCurrentSession.mockResolvedValue({ id: CREATOR_ID, roles: ['CREATOR'] });
    mockGroqFallback.mockResolvedValue(null);
  });

  it('1. agents/run rejeita unauthenticated (401), sessão divergente (401) e BUYER (403) antes de chamar Gateway', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await agentsRunPOST(makeAgentReq({ agentId: 'GROWTH_AGENT', prompt: 'Analise meu funil' }))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: OTHER_ID, roles: ['CREATOR'] });
    expect((await agentsRunPOST(makeAgentReq({ agentId: 'GROWTH_AGENT', prompt: 'Analise meu funil' }))).status).toBe(401);

    mockGetCurrentSession.mockResolvedValueOnce({ id: CREATOR_ID, roles: ['BUYER'] });
    expect((await agentsRunPOST(makeAgentReq({ agentId: 'GROWTH_AGENT', prompt: 'Analise meu funil' }))).status).toBe(403);

    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });

  it('2. agents/run executa via AiCoreGateway (AGENT_MISSION, creditsConsumed=0) e activa fallback local apenas em PROVIDER_UNAVAILABLE', async () => {
    mockGatewayExecute.mockResolvedValueOnce({
      content: 'Plano executivo de crescimento baseado nos dados reais do Supabase.',
      provider: 'GROQ',
      model: 'openai/gpt-oss-120b',
    });

    const resOk = await agentsRunPOST(makeAgentReq({ agentId: 'GROWTH_AGENT', prompt: 'Como escalar vendas em Kz?' }));
    expect(resOk.status).toBe(200);
    const jOk = await resOk.json();
    expect(jOk.success).toBe(true);
    expect(jOk.mode).toBe('GROQ_AI');
    expect(mockGatewayExecute.mock.calls[0][0].operation).toBe('AGENT_MISSION');
    expect(mockGatewayExecute.mock.calls[0][1].creditsConsumed).toBe(0);
    expect(mockGatewayExecute.mock.calls[0][1].identity.authSource).toBe('SUPABASE_AUTH');
    expect(mockGroqFallback).not.toHaveBeenCalled();

    // Fallback em PROVIDER_UNAVAILABLE
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_UNAVAILABLE', internalDiagnostics: '503' })
    );
    const resFb = await agentsRunPOST(makeAgentReq({ agentId: 'GROWTH_AGENT', prompt: 'Como escalar vendas em Kz?' }));
    expect(resFb.status).toBe(200);
    const jFb = await resFb.json();
    expect(jFb.mode).toBe('SKILL_SUMMARY_FALLBACK');

    // Erro de segurança NÃO faz fallback
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'AUTHORIZATION_ERROR', internalDiagnostics: 'denied' })
    );
    const resSec = await agentsRunPOST(makeAgentReq({ agentId: 'GROWTH_AGENT', prompt: 'Como escalar vendas em Kz?' }));
    expect(resSec.status).toBe(403);
  });

  it('3. assistant/chat modo PREPARE exige CREATOR/ADMIN e executa via AiCoreGateway (ASSISTANT_PREPARE)', async () => {
    mockGetCurrentSession.mockResolvedValueOnce({ id: CREATOR_ID, roles: ['BUYER'] });
    const resBuyer = await assistantChatPOST(makeChatReq({ mode: 'PREPARE', message: 'Prepare um plano de vendas' }));
    expect(resBuyer.status).toBe(403);
    expect(mockGatewayExecute).not.toHaveBeenCalled();

    mockGatewayExecute.mockResolvedValueOnce({
      content: 'Proposta estratégica preparada pelo especialista.',
      provider: 'GROQ',
      model: 'openai/gpt-oss-120b',
    });
    const resOk = await assistantChatPOST(makeChatReq({ mode: 'PREPARE', message: 'Prepare um plano de vendas' }));
    expect(resOk.status).toBe(200);
    const jOk = await resOk.json();
    expect(jOk.mode).toBe('PREPARE');
    expect(mockGatewayExecute).toHaveBeenCalledTimes(1);
    expect(mockGatewayExecute.mock.calls[0][0].operation).toBe('ASSISTANT_PREPARE');
    expect(mockGatewayExecute.mock.calls[0][1].identity.authSource).toBe('SUPABASE_AUTH');
  });

  it('4. assistant/chat modo HELP autenticado executa via AiCoreGateway (ASSISTANT_HELP) e faz fallback local em PROVIDER_TIMEOUT', async () => {
    mockGatewayExecute.mockResolvedValueOnce({
      content: 'Pode levantar o seu saldo em /dashboard/finance/withdraw usando IBAN AO06.',
      provider: 'GROQ',
      model: 'openai/gpt-oss-120b',
    });

    const resOk = await assistantChatPOST(makeChatReq({ mode: 'HELP', message: 'Como levantar dinheiro?' }));
    expect(resOk.status).toBe(200);
    const jOk = await resOk.json();
    expect(jOk.mode).toBe('GROQ_AI');
    expect(mockGatewayExecute.mock.calls[0][0].operation).toBe('ASSISTANT_HELP');

    // PROVIDER_TIMEOUT -> fallback KB local
    mockGatewayExecute.mockRejectedValueOnce(
      new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'timeout 30s' })
    );
    const resFb = await assistantChatPOST(makeChatReq({ mode: 'HELP', message: 'Como levantar dinheiro?' }));
    expect(resFb.status).toBe(200);
    const jFb = await resFb.json();
    expect(jFb.mode).toBe('LOCAL_FALLBACK');
  });

  it('5. assistant/chat modo HELP anónimo continua funcional sem inventar userId e sem falhar autenticação', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    mockGetCurrentSession.mockResolvedValueOnce(null);
    mockGroqFallback.mockResolvedValueOnce({ content: 'Resposta pública de ajuda.', modelUsed: 'llama' });

    const resAnon = await assistantChatPOST(makeChatReq({ mode: 'HELP', message: 'O que é a HOT-M?' }));
    expect(resAnon.status).toBe(200);
    const jAnon = await resAnon.json();
    expect(jAnon.mode).toBe('GROQ_AI');
    expect(mockGatewayExecute).not.toHaveBeenCalled();
  });
});
