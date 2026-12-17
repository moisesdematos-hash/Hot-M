import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { callGroqChatWithFailover, type GroqChatOptions } from '@/core/ai/groq-client';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
} from '@/modules/ai-core';
import { searchKnowledgeBase } from '@/modules/knowledge/hotm-knowledge-base';
import { checkRateLimit, rateLimitExceededResponse } from '@/core/security/rate-limiter';
import {
  AssistantOrchestrator,
  detectProhibitedOperation,
  executableActionPayloadSchema,
  routeToSpecialist,
} from '@/modules/agents/assistant-orchestrator';
import type { HotmAgentId } from '@/modules/agents/hotm-agents-service';

const assistantChatSchema = z.object({
  message: z.string().min(1).max(1500),
  mode: z.enum(['HELP', 'PREPARE', 'EXECUTE']).optional().default('HELP'),
  preferredAgentId: z
    .enum([
      'SUPER_CEO_AGENT',
      'COPYWRITER_OFFER_AGENT',
      'MARKET_RADAR_AGENT',
      'RETENTION_LTV_AGENT',
      'CLOSER_AGENT',
      'RECOVERY_AGENT',
      'AFFILIATE_SCOUT_AGENT',
      'TRAFFIC_ADS_AGENT',
      'CFO_PRICING_AGENT',
      'GROWTH_AGENT',
      'TUTOR_AGENT',
      'ADMIN_OPS_AGENT',
    ])
    .optional(),
  actionPayload: executableActionPayloadSchema.optional(),
  externalContent: z.string().max(4000).optional(),
  idempotencyKey: z.string().min(4).max(120).optional(),
  currentPath: z.string().max(240).optional().default('/'),
  history: z
    .array(
      z.object({
        sender: z.enum(['user', 'assistant']),
        text: z.string().max(1500),
      })
    )
    .max(8)
    .optional()
    .default([]),
});

const HOTM_SYSTEM_PROMPT = `Você é o **Assistente Oficial da Plataforma HOT-M** (o ecossistema líder de infoprodutos, cursos, e-books, vídeos Whiteboard 2.0, SaaS, sites, agentes de IA e comércio digital de Angola e CPLP).

Responda sempre em Português claro, prestativo, objetivo e bem formatado (máximo ~200 palavras por resposta, usando listas curtas e **negrito** quando útil).

O QUE A PLATAFORMA HOT-M 2026 POSSUI (conhecimento oficial atualizado):
1. **👑 Centro de Agentes IA (\`/dashboard/agents\`) & API (\`/dashboard/developer\`):**
   - **12 Agentes conectados ao Supabase real via AI Core Gateway:** **👑 Super Agente CEO (Orquestrador Geral)** que coordena os **11 Especialistas** (**✍️ Copywriter & Arquiteto de Ofertas**, **🔎 Radar de Nichos & Mercado**, **🛡️ Retenção, Reembolso Zero & LTV**, **💼 Closer 24/7**, **🔥 Recuperador Multicaixa**, **🤝 Caçador de Afiliados**, **📊 Tráfego & Ads**, **💰 CFO Precificação**, **📈 Growth**, **🎓 Tutor LMS** e **🛡️ Operações Admin**).
   - **3 Modos no Assistente HOT-M:** **Ajuda** (informativo), **Preparar** (rascunhos e análises pelos especialistas sem alterar dados) e **Executar** (ações autorizadas com pré-visualização, confirmação humana e auditoria).
2. **✨ Project Hub & Estúdio IA (\`/dashboard/ai-studio\`):**
   - Projetos independentes conversíveis em produto sem duplicação + **Biblioteca Partilhada entre Studios** (eBook → Whiteboard 2.0, Whiteboard → Preview/LMS, Studios → Página de Vendas/Entrega).
   - **Whiteboard Studio 2.0**, **Estúdio Editorial (eBooks + YouTube → eBook AI)**, **Hybrid Studio**, **Avatar Studio** e **Templates & Agentes**.
   - **Protecção de Créditos IA:** débito atómico com idempotência e **devolução automática de créditos** caso o fornecedor de IA fique indisponível.
3. **🔥 Hotplace (\`/marketplace\`):**
   - Vídeos preview 8s, Destaque 1.ª Página (patrocínio atómico), Paginação configurável, Combos/Bundles e Iscas Gratuitas.
4. **💎 Planos PRO/Studio, Ledger Atómico, Saques em Kwanzas & 4 Gateways (\`/dashboard/billing\` e \`/dashboard/finance\`):**
   - **Starter (Grátis, 30 créditos IA)**, **HOT-M PRO (9.900 Kz/mês, 300 créditos IA)**, **HOT-M Studio & Agência (24.900 Kz/mês, 1.200 créditos IA)** e recargas avulsas **+50 créditos (2.500 Kz)** / **+200 créditos (8.000 Kz)** com protecção anti-duplicação pós-F5.
   - **Ledger Bancário Atómico** (partidas dobradas imutáveis), **Saque Padrão (0% taxa)** e **Saque Express 24h (3% taxa, com estorno 100% se rejeitado antes da transferência)**.
   - Gateways oficiais: Multicaixa Express, Referência ProxyPay, PayPay África e PayPal.

REGRAS:
- No modo AJUDA nunca finja que executou uma alteração de dados.
- Nunca invente funcionalidades que não existem. Indique sempre o caminho ou botão exato no painel.`;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Corpo JSON inválido', code: 'VALIDATION_ERROR' }, { status: 400 });
    }
    const parsed = assistantChatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Pedido inválido', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const {
      message,
      mode,
      preferredAgentId,
      actionPayload,
      externalContent,
      idempotencyKey,
      currentPath,
      history,
    } = parsed.data;

    // Rate limit separado por modo (segurança e proteção contra abuso)
    const rl = checkRateLimit(request, {
      bucket: `assistant_${mode.toLowerCase()}`,
      limit: mode === 'EXECUTE' ? 5 : mode === 'PREPARE' ? 10 : 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    // =========================================================================
    // MODO PREPARAR / MODO EXECUTAR (Exigem autenticação e passam pelo Orquestrador)
    // =========================================================================
    if (mode === 'PREPARE' || mode === 'EXECUTE') {
      const supabase = await createServerSupabaseClient();
      const [{ data: authData }, session] = await Promise.all([
        supabase.auth.getUser(),
        new AuthService(supabase).getCurrentSession(),
      ]);

      const authenticatedUserId = authData?.user?.id ?? null;
      if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
        return NextResponse.json(
          {
            error: `Faça login na sua conta HOT-M para utilizar o modo ${mode === 'EXECUTE' ? 'EXECUTAR' : 'PREPARAR'} com o Super Agent CEO e os 11 especialistas.`,
          },
          { status: 401 }
        );
      }

      const identity = createTrustedAuthIdentity({
        userId: authenticatedUserId,
        roles: session.roles,
        authSource: 'SUPABASE_AUTH',
      });

      const adminDb = getAdminOrFallbackClient(supabase);
      const orchestrator = new AssistantOrchestrator(supabase, adminDb);

      if (mode === 'PREPARE') {
        const isAllowedPrepare = identity.roles.some(
          (r) => r === 'CREATOR' || r === 'ADMIN' || r === 'SUPER_ADMIN'
        );
        if (!isAllowedPrepare) {
          return NextResponse.json(
            {
              error: 'Acesso negado. Apenas criadores ou administradores podem utilizar o modo PREPARAR.',
              code: 'AUTHORIZATION_ERROR',
            },
            { status: 403 }
          );
        }

        const executePrepareLlm = async (
          llmOpts: GroqChatOptions
        ): Promise<{ content: string; modelUsed?: string } | null> => {
          try {
            const gwRes = await AiCoreGateway.execute(
              {
                module: 'assistant',
                operation: 'ASSISTANT_PREPARE',
                messages: llmOpts.messages,
                temperature: llmOpts.temperature,
                maxTokens: llmOpts.maxTokens,
                productId: null,
                projectId: null,
                metadata: { route: 'assistant/chat', mode: 'PREPARE', currentPath },
              },
              {
                identity,
                supabaseClient: adminDb,
                creditsConsumed: 0,
              }
            );
            return { content: gwRes.content, modelUsed: gwRes.modelUsed };
          } catch (gwErr: unknown) {
            const normalized = normalizeAiError(gwErr);
            if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
              return null;
            }
            throw normalized;
          }
        };

        const prepared = await orchestrator.runPrepareMode({
          userId: authenticatedUserId,
          roles: [...identity.roles],
          prompt: message,
          preferredAgentId: preferredAgentId as HotmAgentId | undefined,
          externalContent,
          executeLlm: executePrepareLlm,
        });

        return NextResponse.json({
          success: true,
          mode: 'PREPARE',
          routedAgentId: prepared.routedAgentId,
          routingReason: prepared.routingReason,
          reply: prepared.mission.reply,
          skillsExecuted: prepared.mission.skillsExecuted,
          subAgentsMobilized: prepared.mission.subAgentsMobilized || [],
          actionLinks: [{ label: '👑 Abrir Centro de Agentes', href: '/dashboard/agents' }],
          suggestedFollowUps: [
            'Quero converter esta proposta numa ação no modo EXECUTAR',
            'Analise outro produto do meu catálogo',
          ],
        });
      }

      // MODO EXECUTAR: nunca executa sem confirmação humana explícita!
      const prohibited = detectProhibitedOperation(message);
      if (prohibited) {
        return NextResponse.json({ error: `PROHIBITED_OPERATION: ${prohibited}` }, { status: 403 });
      }

      if (!actionPayload) {
        return NextResponse.json(
          {
            error:
              'Para executar uma ação no MODO EXECUTAR, selecione uma ação autorizada (CREATE_COUPON, APPLY_SALES_PAGE_COPY ou ENABLE_AFFILIATE_PROGRAM) com o produto e parâmetros válidos. Nenhuma alteração foi feita.',
          },
          { status: 400 }
        );
      }

      const confirmation = await orchestrator.prepareExecutionProposal({
        userId: session.id,
        roles: session.roles,
        prompt: message,
        payload: actionPayload,
        preferredAgentId: preferredAgentId as HotmAgentId | undefined,
        externalContent,
        idempotencyKey,
      });

      return NextResponse.json({
        success: true,
        mode: 'EXECUTE_PREVIEW',
        reply: `Pré-visualização pronta (nenhuma alteração foi aplicada ainda): **${confirmation.previewSummary}**\n\nRevise os efeitos abaixo e clique em **Confirmar Execução** para autorizar.`,
        confirmation,
        actionLinks: [{ label: '📊 Abrir Painel', href: '/dashboard' }],
      });
    }

    // =========================================================================
    // MODO AJUDA (Informativo — zero alterações de dados)
    // =========================================================================
    const localMatch = searchKnowledgeBase(message);
    const routingHint = routeToSpecialist(message, ['CREATOR'], preferredAgentId as HotmAgentId | undefined);

    const recentHistory = history.slice(-6).map((h) => ({
      role: (h.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: h.text.slice(0, 800),
    }));

    let helpIdentity: ReturnType<typeof createTrustedAuthIdentity> | null = null;
    let helpDb: ReturnType<typeof getAdminOrFallbackClient> | null = null;
    try {
      const supabase = await createServerSupabaseClient();
      const [{ data: authData }, helpSession] = await Promise.all([
        supabase.auth.getUser(),
        new AuthService(supabase).getCurrentSession(),
      ]);
      if (authData?.user?.id && helpSession && helpSession.id === authData.user.id) {
        helpIdentity = createTrustedAuthIdentity({
          userId: authData.user.id,
          roles: helpSession.roles,
          authSource: 'SUPABASE_AUTH',
        });
        helpDb = getAdminOrFallbackClient(supabase);
      }
    } catch {
      // Utilizador anónimo: nunca inventar userId
    }

    const helpMessages = [
      {
        role: 'system' as const,
        content: `${HOTM_SYSTEM_PROMPT}\n\nPágina atual do utilizador: ${currentPath}\nEspecialista sugerido para o tema: ${routingHint.agentId} (${routingHint.reason})`,
      },
      ...recentHistory,
      {
        role: 'user' as const,
        content: message,
      },
    ];

    let groqRes: { content: string; modelUsed?: string } | null = null;
    if (helpIdentity && helpDb) {
      try {
        const gwRes = await AiCoreGateway.execute(
          {
            module: 'assistant',
            operation: 'ASSISTANT_HELP',
            messages: helpMessages,
            temperature: 0.45,
            maxTokens: 700,
            productId: null,
            projectId: null,
            metadata: { route: 'assistant/chat', mode: 'HELP', currentPath },
          },
          {
            identity: helpIdentity,
            supabaseClient: helpDb,
            creditsConsumed: 0,
          }
        );
        groqRes = { content: gwRes.content, modelUsed: gwRes.modelUsed };
      } catch (gwErr: unknown) {
        const normalized = normalizeAiError(gwErr);
        if (normalized.code !== 'PROVIDER_UNAVAILABLE' && normalized.code !== 'PROVIDER_TIMEOUT') {
          throw normalized;
        }
        groqRes = null;
      }
    } else {
      groqRes = await callGroqChatWithFailover({
        temperature: 0.45,
        maxTokens: 700,
        messages: helpMessages,
      });
    }

    if (groqRes?.content?.trim()) {
      return NextResponse.json({
        success: true,
        mode: 'GROQ_AI',
        assistantMode: 'HELP',
        routedAgentId: routingHint.agentId,
        modelUsed: groqRes.modelUsed,
        reply: groqRes.content.trim(),
        actionLinks: localMatch.actionLinks || [],
        suggestedFollowUps: localMatch.suggestedFollowUps || [],
      });
    }

    return NextResponse.json({
      success: true,
      mode: 'LOCAL_FALLBACK',
      assistantMode: 'HELP',
      routedAgentId: routingHint.agentId,
      reply: localMatch.content,
      actionLinks: localMatch.actionLinks || [],
      suggestedFollowUps: localMatch.suggestedFollowUps || [],
    });
  } catch (err: unknown) {
    if (err instanceof AiCoreError) {
      const pub = err.toPublicError();
      const status =
        err.code === 'AUTHENTICATION_ERROR'
          ? 401
          : err.code === 'AUTHORIZATION_ERROR'
          ? 403
          : err.code === 'VALIDATION_ERROR' || err.code === 'POLICY_VIOLATION'
          ? 400
          : 500;
      return NextResponse.json({ error: pub.message, code: pub.code }, { status });
    }
    const message = err instanceof Error ? err.message : 'Erro interno no Assistente HOT-M';
    const status =
      message.includes('FORBIDDEN') ||
      message.includes('PROHIBITED_OPERATION') ||
      message.includes('PROMPT_INJECTION')
        ? 403
        : message.includes('NOT_FOUND')
        ? 404
        : message.includes('DUPLICATE')
        ? 409
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
