import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/v1/ai-studio/ebook/youtube/route';
import {
  generateOriginalInspirationFromYouTube,
  InvalidTranscriptTimestampError,
  parseManualTranscriptText,
  tryFetchYouTubeTranscript,
} from '@/modules/ebook-studio/youtube-service';
import * as editorialAdapter from '@/modules/ebook-studio/adapter';
import { AiCoreGateway } from '@/modules/ai-core';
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
      id: 'rc_groq_yt',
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

function buildBlueprintJson(opts?: {
  chaptersCount?: number;
  titlesCount?: number;
  emptyTitleField?: boolean;
}) {
  const chaptersCount = opts?.chaptersCount ?? 6;
  const titlesCount = opts?.titlesCount ?? 3;
  const titleOptions = Array.from({ length: titlesCount }, (_, i) => ({
    title: `Título Original ${i + 1}`,
    subtitle: opts?.emptyTitleField && i === 0 ? '   ' : `Subtítulo Editorial ${i + 1}`,
    editorialPromise: `Promessa editorial concreta ${i + 1}`,
    targetAudience: `Público-alvo Angola ${i + 1}`,
  }));
  const proposedOutline = Array.from({ length: chaptersCount }, (_, i) => ({
    title: `Capítulo ${i + 1}: Estratégia Prática`,
    focus: `Desenvolvimento do pilar ${i + 1}`,
    pedagogicalGoal: `Competência prática ${i + 1}`,
  }));

  return JSON.stringify({
    thematicAnalysis: {
      centralTheme: 'Gestão Financeira Prática em Angola',
      mainIdea: 'Estruturar orçamento doméstico e investimento em Kwanza com disciplina.',
      knowledgeArea: 'Finanças Pessoais',
      problemAddressed: 'Falta de controlo de despesas e reserva de emergência.',
      potentialAudience: 'Profissionais e empreendedores em Angola e na CPLP.',
    },
    originalConcept: {
      uniqueAngle: 'Método prático de 30 dias adaptado à realidade económica angolana.',
      editorialObjective: 'Capacitar o leitor a sair das dívidas e investir com segurança.',
      valueProposition: 'Manual passo a passo com planilhas e checklists práticos.',
      targetAudience: 'Jovens adultos e famílias angolanas.',
      differentiatingApproach: 'Exemplos reais em AOA e plano semanal auditável.',
    },
    titleOptions,
    proposedOutline,
  });
}

const VALID_BLUEPRINT_JSON_6 = buildBlueprintJson({ chaptersCount: 6, titlesCount: 3 });

const VALID_ANALYZE_BODY = {
  action: 'analyze_original',
  youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  topicHint: 'Finanças pessoais em Angola',
  language: 'pt-AO',
  chaptersCount: 6,
};

function makeJsonRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/v1/ai-studio/ebook/youtube', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function mockFetchYouTubeAndLlm(llmHandler: () => Response) {
  const llmCalls: string[] = [];
  const watchCalls: string[] = [];
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('youtube.com/oembed')) {
      return new Response(
        JSON.stringify({
          title: 'Gestão Financeira em Angola',
          author_name: 'HOT-M Academy',
          thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('youtube.com/watch')) {
      watchCalls.push(url);
      return new Response('<html></html>', { status: 200 });
    }
    llmCalls.push(url);
    return llmHandler();
  });
  return { spy, llmCalls, watchCalls };
}

function mockMultiLanguageCaptions(tracks: Array<{ languageCode: string; text: string }>) {
  const trackJson = JSON.stringify(
    tracks.map((t) => ({
      languageCode: t.languageCode,
      baseUrl: `https://captions.mock.local/track?lang=${encodeURIComponent(t.languageCode)}`,
    }))
  );
  const fetchedCaptionUrls: string[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('youtube.com/oembed')) {
      return new Response(
        JSON.stringify({
          title: 'Video Multilingue',
          author_name: 'HOT-M',
          thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('youtube.com/watch')) {
      return new Response(`<html><script>var yt = {"captionTracks":${trackJson}};</script></html>`, {
        status: 200,
      });
    }
    if (url.startsWith('https://captions.mock.local/track?lang=')) {
      fetchedCaptionUrls.push(url);
      const lang = decodeURIComponent(url.split('lang=')[1] || '');
      const found = tracks.find((t) => t.languageCode === lang);
      return new Response(
        `<transcript><text start="0.0">${found?.text || 'Fallback'}</text></transcript>`,
        { status: 200 }
      );
    }
    return new Response('Not Found', { status: 404 });
  });

  return { fetchedCaptionUrls };
}

describe('Etapa 8.2 / Momento 3 (Lote L) — eBook YouTube -> AI Core Gateway (Correcções A–D + Regressão)', () => {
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
  // CORRECÇÃO A — EXACTAMENTE 3 TÍTULOS
  // =========================================================================
  describe('Correcção A — Exactamente 3 sugestões de títulos no Modo 1', () => {
    it('aceita exactamente 3 títulos válidos (AI) e acciona fallback heurístico (3 títulos) para 2 títulos, 4 títulos ou campo obrigatório vazio', async () => {
      process.env.GROQ_API_KEY = 'gsk_yt_titles';

      // Exactamente 3 títulos -> PASS (AI)
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: buildBlueprintJson({ chaptersCount: 6, titlesCount: 3 }) } }],
              usage: { prompt_tokens: 400, completion_tokens: 300, total_tokens: 700 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const r3 = await POST(makeJsonRequest(VALID_ANALYZE_BODY));
      expect(r3.status).toBe(200);
      const j3 = await r3.json();
      expect(j3.blueprint.generatedBy).toBe('AI');
      expect(j3.blueprint.titleOptions).toHaveLength(3);

      // Apenas 2 títulos -> fallback HEURISTIC com 3 títulos
      vi.restoreAllMocks();
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: buildBlueprintJson({ chaptersCount: 6, titlesCount: 2 }) } }],
              usage: { prompt_tokens: 400, completion_tokens: 250, total_tokens: 650 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const r2 = await POST(makeJsonRequest(VALID_ANALYZE_BODY));
      expect(r2.status).toBe(200);
      const j2 = await r2.json();
      expect(j2.blueprint.generatedBy).toBe('HEURISTIC');
      expect(j2.blueprint.titleOptions).toHaveLength(3);

      // 4 títulos -> fallback HEURISTIC com 3 títulos
      vi.restoreAllMocks();
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: buildBlueprintJson({ chaptersCount: 6, titlesCount: 4 }) } }],
              usage: { prompt_tokens: 400, completion_tokens: 350, total_tokens: 750 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const r4 = await POST(makeJsonRequest(VALID_ANALYZE_BODY));
      expect(r4.status).toBe(200);
      const j4 = await r4.json();
      expect(j4.blueprint.generatedBy).toBe('HEURISTIC');
      expect(j4.blueprint.titleOptions).toHaveLength(3);

      // Campo obrigatório vazio (subtitle em branco) -> fallback HEURISTIC
      vi.restoreAllMocks();
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: buildBlueprintJson({ chaptersCount: 6, titlesCount: 3, emptyTitleField: true }),
                  },
                },
              ],
              usage: { prompt_tokens: 400, completion_tokens: 300, total_tokens: 700 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const rEmpty = await POST(makeJsonRequest(VALID_ANALYZE_BODY));
      expect(rEmpty.status).toBe(200);
      const jEmpty = await rEmpty.json();
      expect(jEmpty.blueprint.generatedBy).toBe('HEURISTIC');
      expect(jEmpty.blueprint.titleOptions).toHaveLength(3);
    });
  });

  // =========================================================================
  // CORRECÇÃO B — NÚMERO EXACTO DE CAPÍTULOS
  // =========================================================================
  describe('Correcção B — Número exacto de capítulos solicitado (4 a 12)', () => {
    it('aceita quantidade exacta (AI), rejeita quantidade inferior/superior para fallback e valida fallback com 4, 6 e 12 capítulos', async () => {
      process.env.GROQ_API_KEY = 'gsk_yt_chapters';

      // Quantidade exacta (6) -> AI com 6 capítulos e IDs preservados
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: buildBlueprintJson({ chaptersCount: 6, titlesCount: 3 }) } }],
              usage: { prompt_tokens: 400, completion_tokens: 300, total_tokens: 700 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const rExact = await POST(makeJsonRequest({ ...VALID_ANALYZE_BODY, chaptersCount: 6 }));
      expect(rExact.status).toBe(200);
      const jExact = await rExact.json();
      expect(jExact.blueprint.generatedBy).toBe('AI');
      expect(jExact.blueprint.proposedOutline).toHaveLength(6);
      expect(jExact.blueprint.proposedOutline[0].id).toMatch(/^chp_/);

      // Quantidade inferior (solicitou 6, IA devolveu 4) -> fallback HEURISTIC com 6 capítulos
      vi.restoreAllMocks();
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: buildBlueprintJson({ chaptersCount: 4, titlesCount: 3 }) } }],
              usage: { prompt_tokens: 400, completion_tokens: 200, total_tokens: 600 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const rLess = await POST(makeJsonRequest({ ...VALID_ANALYZE_BODY, chaptersCount: 6 }));
      expect(rLess.status).toBe(200);
      const jLess = await rLess.json();
      expect(jLess.blueprint.generatedBy).toBe('HEURISTIC');
      expect(jLess.blueprint.proposedOutline).toHaveLength(6);

      // Quantidade superior (solicitou 6, IA devolveu 8) -> fallback HEURISTIC com 6 capítulos
      vi.restoreAllMocks();
      mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: buildBlueprintJson({ chaptersCount: 8, titlesCount: 3 }) } }],
              usage: { prompt_tokens: 400, completion_tokens: 350, total_tokens: 750 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );
      const rMore = await POST(makeJsonRequest({ ...VALID_ANALYZE_BODY, chaptersCount: 6 }));
      expect(rMore.status).toBe(200);
      const jMore = await rMore.json();
      expect(jMore.blueprint.generatedBy).toBe('HEURISTIC');
      expect(jMore.blueprint.proposedOutline).toHaveLength(6);

      // Fallback com 4, 6 e 12 capítulos
      for (const count of [4, 6, 12] as const) {
        vi.restoreAllMocks();
        mockFetchYouTubeAndLlm(() => new Response('Unavailable', { status: 503 }));
        delete process.env.GEMINI_API_KEY;
        delete process.env.OPENROUTER_API_KEY;
        delete process.env.OPENAI_API_KEY;
        const rFb = await POST(makeJsonRequest({ ...VALID_ANALYZE_BODY, chaptersCount: count }));
        expect(rFb.status).toBe(200);
        const jFb = await rFb.json();
        expect(jFb.blueprint.generatedBy).toBe('HEURISTIC');
        expect(jFb.blueprint.proposedOutline).toHaveLength(count);
        expect(jFb.blueprint.proposedOutline.every((c: { id: string }) => c.id.startsWith('chp_'))).toBe(true);
      }
    });
  });

  // =========================================================================
  // CORRECÇÃO C — VALIDAÇÃO RIGOROSA DE TIMESTAMPS
  // =========================================================================
  describe('Correcção C — Validação de timestamps na transcrição manual', () => {
    it('aceita 02:15, 01:02:15, [02:15] e texto simples sem timestamp', () => {
      const s1 = parseManualTranscriptText('02:15 Primeira parte do curso.');
      expect(s1).toHaveLength(1);
      expect(s1[0]!.startSeconds).toBe(135);
      expect(s1[0]!.timestamp).toBe('02:15');

      const s2 = parseManualTranscriptText('01:02:15 Aula avançada de gestão.');
      expect(s2).toHaveLength(1);
      expect(s2[0]!.startSeconds).toBe(3735);
      expect(s2[0]!.timestamp).toBe('01:02:15');

      const s3 = parseManualTranscriptText('[02:15] Introdução entre parênteses rectos.');
      expect(s3).toHaveLength(1);
      expect(s3[0]!.startSeconds).toBe(135);
      expect(s3[0]!.timestamp).toBe('02:15');

      const sPlain = parseManualTranscriptText('Primeira frase sem timestamp.\nSegunda frase sem timestamp.');
      expect(sPlain).toHaveLength(2);
      expect(sPlain[0]!.startSeconds).toBe(0);
      expect(sPlain[1]!.startSeconds).toBe(20);
    });

    it('rejeita explicitamente 99:99, 01:99:99, timestamps negativos e malformados (serviço + HTTP 400 na rota)', async () => {
      const invalidCases = [
        '99:99 Fora do intervalo',
        '01:99:99 Minutos e segundos inválidos',
        '-01:20 Timestamp negativo',
        '[-02:10] Timestamp negativo entre parênteses',
        '02:5 Segundos malformados',
        '02:ab Letras no timestamp',
        '[02:15 Parêntese não fechado',
        '01:02:03:04 Demasiados segmentos',
      ];

      for (const badTranscript of invalidCases) {
        expect(() => parseManualTranscriptText(badTranscript)).toThrow(InvalidTranscriptTimestampError);
      }

      // Na rota convert_content -> HTTP 400 limpo sem detalhes internos
      mockFetchYouTubeAndLlm(() => new Response('{}', { status: 200 }));
      for (const badTranscript of ['99:99 Texto', '01:99:99 Texto', '-01:20 Texto', '02:ab Texto']) {
        const res = await POST(
          makeJsonRequest({
            action: 'convert_content',
            youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            rightsConfirmed: true,
            manualTranscript: badTranscript,
          })
        );
        expect(res.status).toBe(400);
        const json = await res.json();
        expect(json.code).toBe('VALIDATION_ERROR');
        expect(json.error).toContain('Timestamp inválido');
        expect(json.error).not.toContain('at ');
      }
    });
  });

  // =========================================================================
  // CORRECÇÃO D — IDIOMA DA TRANSCRIÇÃO AUTOMÁTICA
  // =========================================================================
  describe('Correcção D — Selecção de idioma na transcrição automática', () => {
    it('selecciona pt, en, fr, es conforme preferência, faz fallback determinístico quando indisponível e preserva chamadas sem idioma', async () => {
      const allTracks = [
        { languageCode: 'de', text: 'Hallo Welt' },
        { languageCode: 'en', text: 'Hello World' },
        { languageCode: 'fr', text: 'Bonjour le monde' },
        { languageCode: 'es', text: 'Hola mundo' },
        { languageCode: 'pt-PT', text: 'Olá mundo em português' },
      ];

      // 1. Preferência português (pt-AO -> pt-PT)
      mockMultiLanguageCaptions(allTracks);
      const segPt = await tryFetchYouTubeTranscript('dQw4w9WgXcQ', 'pt-AO');
      expect(segPt[0]?.text).toBe('Olá mundo em português');

      // 2. Preferência inglês
      vi.restoreAllMocks();
      mockMultiLanguageCaptions(allTracks);
      const segEn = await tryFetchYouTubeTranscript('dQw4w9WgXcQ', 'en');
      expect(segEn[0]?.text).toBe('Hello World');

      // 3. Preferência francês
      vi.restoreAllMocks();
      mockMultiLanguageCaptions(allTracks);
      const segFr = await tryFetchYouTubeTranscript('dQw4w9WgXcQ', 'fr');
      expect(segFr[0]?.text).toBe('Bonjour le monde');

      // 4. Preferência espanhol
      vi.restoreAllMocks();
      mockMultiLanguageCaptions(allTracks);
      const segEs = await tryFetchYouTubeTranscript('dQw4w9WgXcQ', 'es');
      expect(segEs[0]?.text).toBe('Hola mundo');

      // 5. Idioma solicitado indisponível (fr solicitado, só há de e en -> fallback determinístico en)
      vi.restoreAllMocks();
      mockMultiLanguageCaptions([
        { languageCode: 'de', text: 'Deutsch Text' },
        { languageCode: 'en', text: 'English Fallback' },
      ]);
      const segFallback = await tryFetchYouTubeTranscript('dQw4w9WgXcQ', 'fr');
      expect(segFallback[0]?.text).toBe('English Fallback');

      // 6. Compatibilidade com chamada antiga sem idioma -> escolhe pt-PT
      vi.restoreAllMocks();
      mockMultiLanguageCaptions(allTracks);
      const segLegacy = await tryFetchYouTubeTranscript('dQw4w9WgXcQ');
      expect(segLegacy[0]?.text).toBe('Olá mundo em português');

      // 7. Rota convert_content transmite language='fr' para tryFetchYouTubeTranscript
      vi.restoreAllMocks();
      const { fetchedCaptionUrls } = mockMultiLanguageCaptions(allTracks);
      const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
      const rConvertFr = await POST(
        makeJsonRequest({
          action: 'convert_content',
          youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          rightsConfirmed: true,
          language: 'fr',
          chaptersCount: 2,
        })
      );
      expect(rConvertFr.status).toBe(200);
      expect(fetchedCaptionUrls).toContain('https://captions.mock.local/track?lang=fr');
      expect(gwSpy).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // INTEGRAÇÃO, SEGURANÇA, OBSERVABILIDADE E INTEGRIDADE FINANCEIRA
  // =========================================================================
  describe('Integração — Gateway, Modo 1 sem transcrição, Modo 2 com direitos, Segurança, Observabilidade e Financeiro', () => {
    it('executa Modo 1 via AiCoreGateway sem ler transcrição, exige rightsConfirmed no Modo 2, valida RBAC/auth e preserva integridade financeira + legado', async () => {
      process.env.GROQ_API_KEY = 'gsk_yt_full';
      const gwSpy = vi.spyOn(AiCoreGateway, 'execute');
      const { llmCalls, watchCalls } = mockFetchYouTubeAndLlm(
        () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: VALID_BLUEPRINT_JSON_6 } }],
              usage: { prompt_tokens: 520, completion_tokens: 310, total_tokens: 830 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      );

      // Modo 1 via Gateway (sem transcrição)
      const res = await POST(
        makeJsonRequest({
          ...VALID_ANALYZE_BODY,
          productId: '22222222-2222-4222-8222-222222222222',
          projectId: '33333333-3333-4333-8333-333333333333',
        })
      );
      expect(res.status).toBe(200);
      expect(watchCalls).toHaveLength(0);
      expect(gwSpy).toHaveBeenCalledTimes(1);
      const firstCall = gwSpy.mock.calls[0]!;
      expect((firstCall[0] as Record<string, unknown>).operation).toBe('EBOOK_IDEATION');
      expect(firstCall[1].creditsConsumed).toBe(0);
      expect(mockState.writes).toHaveLength(1);
      expect(mockState.writes[0]!.payload.credits_consumed).toBe(0);
      expect(mockState.writes[0]!.payload.cost_status).toBe('ACTUAL');

      // Modo 2 sem rightsConfirmed=true -> rejeitado com HTTP 400
      const rNoRights = await POST(
        makeJsonRequest({
          action: 'convert_content',
          youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          rightsConfirmed: false,
          manualTranscript: '00:00 Texto',
        })
      );
      expect(rNoRights.status).toBe(400);

      // Não autenticado -> 401; sessão divergente -> 401; BUYER/AFFILIATE -> 403 sem LLM
      const llmBeforeSec = llmCalls.length;
      mockState.authUserId = null;
      expect((await POST(makeJsonRequest(VALID_ANALYZE_BODY))).status).toBe(401);

      mockState.authUserId = '11111111-1111-4111-8111-111111111111';
      mockState.session = { id: '99999999-9999-4999-8999-999999999999', roles: ['CREATOR'] };
      expect((await POST(makeJsonRequest(VALID_ANALYZE_BODY))).status).toBe(401);

      for (const deniedRole of ['BUYER', 'AFFILIATE'] as const) {
        mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: [deniedRole] };
        expect((await POST(makeJsonRequest(VALID_ANALYZE_BODY))).status).toBe(403);
      }
      expect(llmCalls.length).toBe(llmBeforeSec);

      // Erro interno na construção do blueprint -> HTTP 500 sem fallback silencioso
      mockState.session = { id: '11111111-1111-4111-8111-111111111111', roles: ['CREATOR'] };
      vi.spyOn(editorialAdapter, 'nextEditorialId').mockImplementationOnce(() => {
        throw new Error('Crash gsk_secret_yt_500');
      });
      const rCrash = await POST(makeJsonRequest(VALID_ANALYZE_BODY));
      expect(rCrash.status).toBe(500);
      const jCrash = await rCrash.json();
      expect(jCrash.blueprint).toBeUndefined();
      expect(jCrash.error).not.toContain('gsk_secret');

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

      // Caminho legado sem options continua funcional
      vi.restoreAllMocks();
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: VALID_BLUEPRINT_JSON_6 } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const legacy = await generateOriginalInspirationFromYouTube({
        meta: {
          videoId: 'dQw4w9WgXcQ',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          title: 'Teste Legado YouTube',
          channelName: 'HOT-M',
          thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        },
        chaptersCount: 6,
      });
      expect(legacy.generatedBy).toBe('AI');
      expect(legacy.titleOptions).toHaveLength(3);
      expect(legacy.proposedOutline).toHaveLength(6);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });
});
