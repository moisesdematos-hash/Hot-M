import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import JSZip from 'jszip';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/whiteboard/v2/generate/route';
import { generateWhiteboardV2Project } from '@/modules/whiteboard-studio/scene-composer';
import * as whiteboardAdapter from '@/modules/whiteboard-studio/adapter';
import { AiCoreError, AiCoreGateway } from '@/modules/ai-core';
import { resetAiTelemetry } from '@/core/ai/groq-client';
import { AI_PLANS, AI_OPERATION_COSTS } from '@/modules/ai-studio/ai-credits-service';

const mockState = vi.hoisted(() => ({
  authUserId: '11111111-1111-4111-8111-111111111111' as string | null,
  session: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['CREATOR'],
  } as { id: string; roles: string[] } | null,
  getUserCalls: 0,
  writes: [] as Array<{ table: string; op: string; payload: Record<string, unknown> }>,
  dbOps: [] as Array<{ target: string; op: 'insert' | 'update' | 'delete' | 'upsert' | 'rpc'; payload: unknown }>,
}));

function buildMockDb(): SupabaseClient {
  const rateCards = [
    {
      id: 'rc_groq_v2',
      provider: 'GROQ',
      model_id: 'openai/gpt-oss-120b',
      operation_type: 'CHAT_COMPLETION',
      tariff_version: '2026-12-official-v2',
      unit_type: 'TOKENS_1M',
      input_rate_micros: 150_000,
      output_rate_micros: 600_000,
      provider_currency: 'USD',
      effective_from: '2026-01-01T00:00:00Z',
      effective_to: null,
      is_active: true,
    },
  ];
  const exchangeRates = [
    { base_currency: 'USD', target_currency: 'AOA', rate: 900, created_at: '2026-01-01T00:00:00Z' },
  ];

  const client = {
    auth: {
      getUser: async () => {
        mockState.getUserCalls += 1;
        return {
          data: { user: mockState.authUserId ? { id: mockState.authUserId } : null },
          error: null,
        };
      },
    },
    rpc(fnName: string, args?: unknown) {
      mockState.dbOps.push({ target: fnName, op: 'rpc', payload: args ?? null });
      return Promise.resolve({ data: null, error: null });
    },
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingInsert: Record<string, unknown> | null = null;

      const execSelect = () => {
        const rows =
          table === 'ai_provider_rate_cards'
            ? rateCards
            : table === 'exchange_rates'
            ? exchangeRates
            : [];
        return { data: rows.filter((r) => filters.every((f) => f(r))), error: null };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        order: () => builder,
        insert(payload: Record<string, unknown>) {
          const inserted = {
            id: `${table}_${mockState.writes.length + 1}`,
            created_at: new Date().toISOString(),
            ...payload,
          };
          mockState.writes.push({ table, op: 'insert', payload: inserted });
          mockState.dbOps.push({ target: table, op: 'insert', payload: inserted });
          pendingInsert = inserted;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          mockState.dbOps.push({ target: table, op: 'update', payload });
          return builder;
        },
        delete() {
          mockState.dbOps.push({ target: table, op: 'delete', payload: null });
          return builder;
        },
        upsert(payload: Record<string, unknown>) {
          mockState.dbOps.push({ target: table, op: 'upsert', payload });
          return builder;
        },
        single() {
          if (pendingInsert) return Promise.resolve({ data: pendingInsert, error: null });
          const res = execSelect();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        then(resolve: (val: unknown) => void) {
          resolve(pendingInsert ? { data: pendingInsert, error: null } : execSelect());
        },
      };
      return builder;
    },
  };

  return client as unknown as SupabaseClient;
}

vi.mock('@/core/database/supabase-server', () => ({
  createServerSupabaseClient: async () => buildMockDb(),
}));

vi.mock('@/core/database/supabase-admin', () => ({
  getAdminOrFallbackClient: () => buildMockDb(),
}));

vi.mock('@/modules/auth/auth-service', () => ({
  AuthService: class MockAuthService {
    async getCurrentSession() {
      return mockState.session;
    }
  },
}));

const VALID_V2_JSON = JSON.stringify({
  scenes: [
    {
      title: 'Introdução à Energia Solar',
      pedagogicalGoal: 'Compreender o funcionamento de painéis fotovoltaicos',
      narration:
        'Nesta cena explicamos como os painéis solares convertem a luz do sol em eletricidade limpa para residências e empresas em Angola.',
      points: ['Captação fotovoltaica', 'Inversor de corrente', 'Armazenamento em bateria'],
      visualLayout: 'flowchart',
      assetKey: 'solar_panel',
    },
    {
      title: 'Dimensionamento Prático',
      pedagogicalGoal: 'Calcular o consumo diário em kWh',
      narration:
        'Para dimensionar corretamente um sistema solar, somamos a potência de cada equipamento e multiplicamos pelas horas de utilização diária.',
      points: ['Levantar cargas', 'Calcular kWh/dia', 'Definir autonomia'],
      visualLayout: 'chart',
      assetKey: 'building',
    },
  ],
});

const VALID_JSON_BODY = {
  creationMode: 'IDEA',
  title: 'Energia Solar Residencial',
  topic: 'Sistemas Fotovoltaicos em Angola',
  targetDurationMinutes: 2,
};

function makeJsonRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/whiteboard/v2/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeMultipartRequest(formData: FormData) {
  return new Request('http://localhost/api/v1/ai-studio/whiteboard/v2/generate', {
    method: 'POST',
    body: formData,
  });
}

function makeValidPdfBytes(text: string): Uint8Array {
  const pdf = `%PDF-1.4\n1 0 obj\n<< /Length 80 >>\nstream\nBT (${text}) Tj ET\nendstream\nendobj\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

async function makeValidDocxBytes(paragraphText: string): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${paragraphText}</w:t></w:r></w:p></w:body></w:document>`
  );
  return zip.generateAsync({ type: 'uint8array' });
}

function mockGroqSuccess(content = VALID_V2_JSON) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 600, completion_tokens: 350, total_tokens: 950 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  );
}

describe('Etapa 8.2 / Momento 3 (Lote K) — Whiteboard v2 Generate -> AI Core Gateway (Suite Reforçada)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    mockState.authUserId = '11111111-1111-4111-8111-111111111111';
    mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
    mockState.getUserCalls = 0;
    mockState.writes = [];
    mockState.dbOps = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiTelemetry();
    process.env = { ...origEnv };
  });

  // =========================================================================
  // 7.1 MULTIPART — FORMATOS VÁLIDOS E VALIDAÇÃO RIGOROSA DE FICHEIROS & CAMPOS
  // =========================================================================
  describe('7.1 Multipart — Formatos válidos (TXT, MD, PDF, DOCX) e validação de ficheiros/campos', () => {
    it('aceita TXT, MD, PDF e DOCX válidos com passagem pelo AiCoreGateway e associação de productId/studioProjectId', async () => {
      process.env.GROQ_API_KEY = 'gsk_wbv2_multi_ok';
      const gwSpy = vi.spyOn(AiCoreGateway, 'execute');

      // 1. TXT válido
      mockGroqSuccess();
      const fdTxt = new FormData();
      fdTxt.append('file', new File(['Texto técnico sobre energia solar em Angola.'], 'solar.txt', { type: 'text/plain' }));
      fdTxt.append('title', 'Documento Solar TXT');
      fdTxt.append('styleId', 'TECHNICAL');
      fdTxt.append('targetDurationMinutes', '4');
      fdTxt.append('productId', '22222222-2222-4222-8222-222222222222');
      fdTxt.append('studioProjectId', '33333333-3333-4333-8333-333333333333');
      const rTxt = await POST(makeMultipartRequest(fdTxt));
      expect(rTxt.status).toBe(200);
      const jTxt = await rTxt.json();
      expect(jTxt.success).toBe(true);
      expect(jTxt.generatedBy).toBe('AI');
      expect(jTxt.extractedChars).toBeGreaterThan(10);
      expect(mockState.writes).toHaveLength(1);
      expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
      expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');

      // 2. MD válido (com UUIDs vazios normalizados para null)
      mockState.writes = [];
      mockGroqSuccess();
      const fdMd = new FormData();
      fdMd.append('file', new File(['# Energia Solar\n\nGuia prático de dimensionamento em Angola.'], 'guia.md', { type: 'text/markdown' }));
      fdMd.append('productId', '');
      fdMd.append('projectId', '');
      const rMd = await POST(makeMultipartRequest(fdMd));
      expect(rMd.status).toBe(200);
      const jMd = await rMd.json();
      expect(jMd.success).toBe(true);
      expect(jMd.generatedBy).toBe('AI');
      expect(mockState.writes).toHaveLength(1);
      expect(mockState.writes[0].payload.product_id).toBeNull();
      expect(mockState.writes[0].payload.project_id).toBeNull();

      // 3. PDF válido
      mockState.writes = [];
      mockGroqSuccess();
      const pdfBytes = makeValidPdfBytes('Energia solar fotovoltaica aplicada em Luanda Angola');
      const fdPdf = new FormData();
      fdPdf.append('file', new File([pdfBytes], 'manual.pdf', { type: 'application/pdf' }));
      fdPdf.append('title', 'Manual PDF Solar');
      const rPdf = await POST(makeMultipartRequest(fdPdf));
      expect(rPdf.status).toBe(200);
      const jPdf = await rPdf.json();
      expect(jPdf.success).toBe(true);
      expect(jPdf.generatedBy).toBe('AI');
      expect(jPdf.extractedChars).toBeGreaterThanOrEqual(12);

      // 4. DOCX válido
      mockState.writes = [];
      mockGroqSuccess();
      const docxBytes = await makeValidDocxBytes('Infraestrutura elétrica e distribuição segura em Angola.');
      const fdDocx = new FormData();
      fdDocx.append(
        'file',
        new File([docxBytes], 'curso.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
      );
      fdDocx.append('title', 'Curso DOCX');
      const rDocx = await POST(makeMultipartRequest(fdDocx));
      expect(rDocx.status).toBe(200);
      const jDocx = await rDocx.json();
      expect(jDocx.success).toBe(true);
      expect(jDocx.generatedBy).toBe('AI');
      expect(jDocx.extractedChars).toBeGreaterThan(10);

      expect(gwSpy).toHaveBeenCalledTimes(4);
    });

    it('rejeita com 400: ficheiro inexistente, vazio, extensão não suportada, conteúdo incompatível, corrompido, acima do limite e texto > 40.000 chars', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      // Ficheiro inexistente
      const fdMissing = new FormData();
      fdMissing.append('title', 'Sem Ficheiro');
      expect((await POST(makeMultipartRequest(fdMissing))).status).toBe(400);

      // Ficheiro vazio
      const fdEmpty = new FormData();
      fdEmpty.append('file', new File([''], 'vazio.txt', { type: 'text/plain' }));
      expect((await POST(makeMultipartRequest(fdEmpty))).status).toBe(400);

      // Extensão não suportada
      const fdUnsupported = new FormData();
      fdUnsupported.append('file', new File(['binary'], 'malware.exe', { type: 'application/octet-stream' }));
      expect((await POST(makeMultipartRequest(fdUnsupported))).status).toBe(400);

      // Conteúdo incompatível com extensão (.pdf contendo texto plano sem %PDF-)
      const fdFakePdf = new FormData();
      fdFakePdf.append('file', new File(['isto nao e um pdf real'], 'falso.pdf', { type: 'application/pdf' }));
      expect((await POST(makeMultipartRequest(fdFakePdf))).status).toBe(400);

      // Conteúdo incompatível com extensão (.docx sem assinatura ZIP PK)
      const fdFakeDocx = new FormData();
      fdFakeDocx.append('file', new File(['isto nao e um docx real'], 'falso.docx', { type: 'application/octet-stream' }));
      expect((await POST(makeMultipartRequest(fdFakeDocx))).status).toBe(400);

      // Conteúdo binário incompatível com .txt (cabeçalho PDF disfarçado de .txt)
      const fdBinTxt = new FormData();
      fdBinTxt.append('file', new File([makeValidPdfBytes('PDF disfarcado de txt')], 'falso.txt', { type: 'text/plain' }));
      expect((await POST(makeMultipartRequest(fdBinTxt))).status).toBe(400);

      // Ficheiro PDF corrompido (tem %PDF- mas sem camada de texto extraível)
      const fdCorruptPdf = new FormData();
      fdCorruptPdf.append('file', new File(['%PDF-1.4\ncorrupted-no-streams%%EOF'], 'corrompido.pdf', { type: 'application/pdf' }));
      const rCorruptPdf = await POST(makeMultipartRequest(fdCorruptPdf));
      expect(rCorruptPdf.status).toBe(400);
      const jCorruptPdf = await rCorruptPdf.json();
      expect(jCorruptPdf.error).not.toContain('at ');

      // Ficheiro DOCX corrompido (assinatura PK\x03\x04 mas ZIP inválido)
      const fdCorruptDocx = new FormData();
      fdCorruptDocx.append(
        'file',
        new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xde, 0xad, 0xbe, 0xef])], 'corrompido.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
      );
      expect((await POST(makeMultipartRequest(fdCorruptDocx))).status).toBe(400);

      // Ficheiro acima do limite de 15 MB
      const oversized = new Uint8Array(15 * 1024 * 1024 + 1);
      oversized.fill(0x61); // 'a'
      const fdOversized = new FormData();
      fdOversized.append('file', new File([oversized], 'gigante.txt', { type: 'text/plain' }));
      expect((await POST(makeMultipartRequest(fdOversized))).status).toBe(400);

      // Texto extraído acima do limite de 40.000 caracteres
      const longText = 'A'.repeat(40_001);
      const fdTooLongText = new FormData();
      fdTooLongText.append('file', new File([longText], 'longo.txt', { type: 'text/plain' }));
      expect((await POST(makeMultipartRequest(fdTooLongText))).status).toBe(400);

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockState.writes).toHaveLength(0);
    });

    it('rejeita com 400 campos FormData inválidos: UUID, duração (<0.5, >15, não numérica), título e estilo', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const baseFile = () =>
        new File(['Conteúdo válido sobre finanças pessoais em Angola.'], 'financas.txt', { type: 'text/plain' });

      // UUID inválido em productId
      const fdBadProd = new FormData();
      fdBadProd.append('file', baseFile());
      fdBadProd.append('productId', 'nao-e-uuid');
      expect((await POST(makeMultipartRequest(fdBadProd))).status).toBe(400);

      // UUID inválido em studioProjectId
      const fdBadStudioProj = new FormData();
      fdBadStudioProj.append('file', baseFile());
      fdBadStudioProj.append('studioProjectId', 'uuid-invalido');
      expect((await POST(makeMultipartRequest(fdBadStudioProj))).status).toBe(400);

      // Duração inferior ao mínimo (< 0.5)
      const fdLowDur = new FormData();
      fdLowDur.append('file', baseFile());
      fdLowDur.append('targetDurationMinutes', '0.2');
      expect((await POST(makeMultipartRequest(fdLowDur))).status).toBe(400);

      // Duração superior ao máximo (> 15)
      const fdHighDur = new FormData();
      fdHighDur.append('file', baseFile());
      fdHighDur.append('targetDurationMinutes', '18');
      expect((await POST(makeMultipartRequest(fdHighDur))).status).toBe(400);

      // Duração não numérica
      const fdNanDur = new FormData();
      fdNanDur.append('file', baseFile());
      fdNanDur.append('targetDurationMinutes', 'muito-tempo');
      expect((await POST(makeMultipartRequest(fdNanDur))).status).toBe(400);

      // Título curto demais (< 2 chars)
      const fdShortTitle = new FormData();
      fdShortTitle.append('file', baseFile());
      fdShortTitle.append('title', 'A');
      expect((await POST(makeMultipartRequest(fdShortTitle))).status).toBe(400);

      // Título longo demais (> 200 chars)
      const fdLongTitle = new FormData();
      fdLongTitle.append('file', baseFile());
      fdLongTitle.append('title', 'T'.repeat(201));
      expect((await POST(makeMultipartRequest(fdLongTitle))).status).toBe(400);

      // Estilo inválido
      const fdBadStyle = new FormData();
      fdBadStyle.append('file', baseFile());
      fdBadStyle.append('styleId', 'ESTILO_INEXISTENTE');
      expect((await POST(makeMultipartRequest(fdBadStyle))).status).toBe(400);

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockState.writes).toHaveLength(0);
    });
  });

  // =========================================================================
  // 7.2 FALLBACK E ERROS — ISOLAMENTO ESTRITO DO SCENE COMPOSER
  // =========================================================================
  describe('7.2 Fallback e erros — Condições permitidas vs propagação sem fallback silencioso', () => {
    it('acciona fallback COMPOSER_ENGINE em PROVIDER_UNAVAILABLE, PROVIDER_TIMEOUT, JSON inválido, JSON vazio e JSON estruturalmente inválido', async () => {
      // 1. PROVIDER_UNAVAILABLE
      process.env.GROQ_API_KEY = 'gsk_invalid';
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Unauthorized', { status: 401 }));

      const rUnav = await POST(makeJsonRequest(VALID_JSON_BODY));
      expect(rUnav.status).toBe(200);
      expect((await rUnav.json()).generatedBy).toBe('COMPOSER_ENGINE');
      expect(mockState.writes).toHaveLength(0);

      // 2. PROVIDER_TIMEOUT
      vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(
        new AiCoreError({ code: 'PROVIDER_TIMEOUT', internalDiagnostics: 'Timeout simulado' })
      );
      const rTimeout = await POST(makeJsonRequest(VALID_JSON_BODY));
      expect(rTimeout.status).toBe(200);
      expect((await rTimeout.json()).generatedBy).toBe('COMPOSER_ENGINE');

      // 3. JSON inválido
      vi.restoreAllMocks();
      process.env.GROQ_API_KEY = 'gsk_badjson';
      mockGroqSuccess('NOT_JSON {{{');
      expect((await (await POST(makeJsonRequest(VALID_JSON_BODY))).json()).generatedBy).toBe('COMPOSER_ENGINE');

      // 4. JSON vazio
      mockGroqSuccess('   ');
      expect((await (await POST(makeJsonRequest(VALID_JSON_BODY))).json()).generatedBy).toBe('COMPOSER_ENGINE');

      // 5. JSON estruturalmente inválido (scenes com tipos errados / sem narração válida)
      mockGroqSuccess(JSON.stringify({ scenes: [{ title: 123, points: 'not-an-array' }] }));
      expect((await (await POST(makeJsonRequest(VALID_JSON_BODY))).json()).generatedBy).toBe('COMPOSER_ENGINE');

      // 6. JSON estruturalmente inválido (scenes vazio)
      mockGroqSuccess(JSON.stringify({ scenes: [] }));
      expect((await (await POST(makeJsonRequest(VALID_JSON_BODY))).json()).generatedBy).toBe('COMPOSER_ENGINE');
    });

    it('NUNCA acciona fallback em 401, 403, POLICY_VIOLATION (400) nem em erro interno de composição (500 sanitizado)', async () => {
      for (const [err, expectedStatus, expectedCode] of [
        [new AiCoreError({ code: 'AUTHENTICATION_ERROR' }), 401, 'AUTHENTICATION_ERROR'],
        [new AiCoreError({ code: 'AUTHORIZATION_ERROR' }), 403, 'AUTHORIZATION_ERROR'],
        [new AiCoreError({ code: 'POLICY_VIOLATION', internalDiagnostics: 'Operação bloqueada' }), 400, 'POLICY_VIOLATION'],
        [new Error('Crash gsk_secret_wbv2_999\n    at secret_v2.ts:91'), 500, 'INTERNAL_ERROR'],
      ] as const) {
        vi.spyOn(AiCoreGateway, 'execute').mockRejectedValueOnce(err);
        const rErr = await POST(makeJsonRequest(VALID_JSON_BODY));
        expect(rErr.status).toBe(expectedStatus);
        const jErr = await rErr.json();
        expect(jErr.project).toBeUndefined();
        expect(jErr.code).toBe(expectedCode);
        expect(jErr.error).not.toContain('gsk_secret');
        expect(jErr.error).not.toContain('secret_v2.ts');
      }

      // Erro interno durante a composição de cenas (syncProjectTimeline) -> HTTP 500, SEM fallback silencioso
      process.env.GROQ_API_KEY = 'gsk_wbv2_composer_crash';
      mockGroqSuccess(VALID_V2_JSON);
      vi.spyOn(whiteboardAdapter, 'syncProjectTimeline').mockImplementationOnce(() => {
        throw new Error('Falha interna no motor de composição gsk_leak_123');
      });

      const rComposerCrash = await POST(makeJsonRequest(VALID_JSON_BODY));
      expect(rComposerCrash.status).toBe(500);
      const jCrash = await rComposerCrash.json();
      expect(jCrash.code).toBe('INTERNAL_ERROR');
      expect(jCrash.project).toBeUndefined();
      expect(jCrash.generatedBy).toBeUndefined();
      expect(jCrash.error).not.toContain('gsk_leak_123');
    });
  });

  // =========================================================================
  // 7.3 SEGURANÇA — AUTH CRUZADA, ANTI-SPOOFING E RBAC COMPLETO
  // =========================================================================
  describe('7.3 Segurança — Autenticação cruzada, anti-spoofing e RBAC completo', () => {
    it('rejeita não autenticado, sessão divergente, BUYER e AFFILIATE (com spoofing userId/role) sem executar LLM', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      // Não autenticado -> 401
      mockState.authUserId = null;
      expect((await POST(makeJsonRequest(VALID_JSON_BODY))).status).toBe(401);
      expect(mockState.getUserCalls).toBe(1);

      // Sessão divergente -> 401
      mockState.authUserId = '11111111-1111-4111-8111-111111111111';
      mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
      expect((await POST(makeJsonRequest(VALID_JSON_BODY))).status).toBe(401);

      // JSON malformado -> 400
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
      const rBadJson = await POST(
        new Request('http://localhost/api/v1/ai-studio/whiteboard/v2/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{malformed',
        })
      );
      expect(rBadJson.status).toBe(400);

      // BUYER e AFFILIATE rejeitados mesmo com spoofing de userId e role/roles no body -> 403
      for (const deniedRole of ['BUYER', 'AFFILIATE'] as const) {
        mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [deniedRole] };
        const r403 = await POST(
          makeJsonRequest({
            ...VALID_JSON_BODY,
            userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            role: 'SUPER_ADMIN',
            roles: ['ADMIN', 'SUPER_ADMIN'],
          })
        );
        expect(r403.status).toBe(403);
        const j403 = await r403.json();
        expect(j403.code).toBe('AUTHORIZATION_ERROR');
        expect(j403.project).toBeUndefined();
      }

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockState.writes).toHaveLength(0);
    });

    it('autoriza CREATOR, ADMIN e SUPER_ADMIN e ignora spoofing de userId na atribuição de identidade', async () => {
      process.env.GROQ_API_KEY = 'gsk_wbv2_roles';

      for (const allowedRole of ['CREATOR', 'ADMIN', 'SUPER_ADMIN'] as const) {
        mockState.writes = [];
        mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [allowedRole] };
        mockGroqSuccess();

        const res = await POST(
          makeJsonRequest({
            ...VALID_JSON_BODY,
            userId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          })
        );
        expect(res.status).toBe(200);
        expect(mockState.writes).toHaveLength(1);
        expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
      }
    });
  });

  // =========================================================================
  // 7.4 OBSERVABILIDADE, INTEGRIDADE FINANCEIRA E RETROCOMPATIBILIDADE
  // =========================================================================
  describe('7.4 Observabilidade (mock), integridade financeira e retrocompatibilidade', () => {
    it('executa 1 chamada Gateway, regista 1 evento ACTUAL com credits_consumed=0, sem escritas financeiras e preserva caminho legado', async () => {
      process.env.GROQ_API_KEY = 'gsk_wbv2_obs';
      const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
      mockGroqSuccess();

      const res = await POST(
        makeJsonRequest({
          ...VALID_JSON_BODY,
          productId: '22222222-2222-4222-8222-222222222222',
          projectId: '33333333-3333-4333-8333-333333333333',
        })
      );
      expect(res.status).toBe(200);
      expect(gwSpy).toHaveBeenCalledTimes(1);

      const [gwReq, gwOpts] = gwSpy.mock.calls[0];
      const reqObj = gwReq as Record<string, unknown>;
      expect(reqObj.operation).toBe('WHITEBOARD_GENERATION');
      expect(reqObj.temperature).toBe(0.6);
      expect(reqObj.maxTokens).toBe(2800);
      expect(reqObj.jsonMode).toBe(true);
      expect(gwOpts.identity.authSource).toBe('SUPABASE_AUTH');
      expect(gwOpts.identity.userId).toBe('11111111-1111-4111-8111-111111111111');
      expect(gwOpts.creditsConsumed).toBe(0);

      expect(mockState.writes).toHaveLength(1);
      expect(mockState.writes[0].table).toBe('ai_usage_cost_events');
      expect(mockState.writes[0].payload.user_id).toBe('11111111-1111-4111-8111-111111111111');
      expect(mockState.writes[0].payload.product_id).toBe('22222222-2222-4222-8222-222222222222');
      expect(mockState.writes[0].payload.project_id).toBe('33333333-3333-4333-8333-333333333333');
      expect(mockState.writes[0].payload.credits_consumed).toBe(0);
      expect(mockState.writes[0].payload.cost_status).toBe('ACTUAL');

      // Anti-escrita financeira
      expect(mockState.dbOps.filter((op) => op.op !== 'insert')).toHaveLength(0);
      expect(
        mockState.dbOps.filter((op) =>
          /ledger|credit_wallet|credit_transaction|order|payment|offer|price|withdrawal|refund|balance/i.test(
            op.target
          )
        )
      ).toHaveLength(0);
      expect(AI_PLANS.find((p) => p.id === 'PRO')?.priceAoa).toBe(9900);
      expect(AI_OPERATION_COSTS.EBOOK_CHAPTER).toBe(5);

      // Retrocompatibilidade sem options (caminho legado)
      const fetchSpy = mockGroqSuccess();
      const legacy = await generateWhiteboardV2Project({
        creationMode: 'IDEA',
        title: 'Teste Legado V2',
        topic: 'Teste Legado V2',
      });
      expect(legacy.generatedBy).toBe('AI');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });
});
