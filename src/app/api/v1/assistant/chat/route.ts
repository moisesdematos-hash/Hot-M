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
import { sanitizeActionLinks } from '@/modules/knowledge/assistant-links';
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

const HOTM_SYSTEM_PROMPT = `Você é o **Assistente Oficial da Plataforma HOT-M** (ecossistema líder de infoprodutos, cursos, e-books, vídeos Whiteboard 2.0, SaaS, agentes de IA e comércio digital de Angola e CPLP).

Responda sempre em Português claro, prestativo, objetivo e bem formatado (máximo ~220 palavras por resposta, usando listas curtas e **negrito** quando útil).

=== MAPA OFICIAL DE ABAS E ROTAS REAIS DO HOT-M (USE EXCLUSIVAMENTE ESTAS) ===
Menu superior do Painel (\`/dashboard\`):
1. **Painel Geral** (\`/dashboard\`) — KPIs, **🏆 Placas & Metas de Facturação HOT-M** (100k, 500k, 1M, 5M Kz), **🏪 Minha Loja / Link da Bio** (\`/creator/[id]\`), **Guia Primeira Venda em 3 Passos** e atalhos (**✨ Abrir Estúdio IA**, **+ Criar Novo Produto** \`/dashboard/products/new\`, **Solicitar Saque** \`/dashboard/finance/withdraw\`, **💬 Recuperar Vendas** \`/dashboard/recovery\`, **🏆 Ranking & XP** \`/dashboard/leaderboard\`, **🔔 Notificações** \`/dashboard/notifications\`).
2. **✨ Estúdio IA** (\`/dashboard/ai-studio\`) — Project Hub (com alternador **⊞ Mosaico / ☰ Linhas em Detalhes**, botão **🗑️ Apagar** e botão direto **🚀 Publicar** em projetos ligados a produto) + 4 modos: **Whiteboard Studio 2.0** (\`?tab=WHITEBOARD\`, com **258 ilustrações vetoriais em 12 nichos** e narração limpa), **Estúdio Editorial / eBooks + YouTube → eBook** (\`?tab=EBOOK\`, com **Regenerar capítulo 1x–5x até 12.000 palavras**, **✨ Gerar Capa Realista IA**, **🎨 Ilustrar Livro Completo em 1 clique**, imagens realistas por capítulo, **Seletor Cultural 🇦🇴 Angola / 🌍 CPLP / 🌐 Global**, **Marketing 360° com Criativos IA** e **👑 Kit Brand DNA 360°**), **Hybrid Studio** (\`?tab=HYBRID\`) e **Templates & Agentes** (\`?tab=TEMPLATES_AGENTS\`, com **65 Templates Oficiais Prontos para Vender**: 20 IA, 15 Software, 15 E-books e 15 Web Design).
3. **🔥 Hotplace** (\`/marketplace\`) — vitrine estilo Amazon/AliExpress com **⚡ Ofertas Relâmpago do Dia** (cronómetro), **❤️ Favoritos (\`♡ Guardar\`)**, **⚖️ Comparador Lado a Lado** (até 3 produtos), vista **⊞ Mosaico / ☰ Detalhes** (3 colunas com Buy Box e modal de 4 abas), vídeos 8s (com **📶 Modo Economia de Dados**), Destaque 1.ª Página, Combos e Iscas 0 Kz.
4. **Produtos** (\`/dashboard/products\`) — busca e filtros por estado, botão exclusivo **\`🚀 Publicar\`**, **\`📋 Duplicar\`** em 1 clique, **\`🗑️ Apagar\`**, **\`📲 Partilhar\`** (WhatsApp, QR Code e **\`🎨 Baixar Cartaz Stories\`** PNG), criação em \`/dashboard/products/new\` (com **✨ Gerar Capa Profissional IA + 📦 Mockup 3D**, **Calculadora de Lucro Líquido AOA** e **🚀 Publicar Agora**). Em **✏️ Editar Produto** (\`/dashboard/products/[id]/edit\`): **👑 Kit Identidade Visual 360° (Brand DNA — 5 peças coordenadas em 1 clique)**, **✨ Gerar Capa Profissional IA**, **\`✨ Melhorar Título & Descrição com IA\`**, **Checklist "Pronto para Publicar" + Score (0–100%)**, **Calculadora de Lucro Líquido**, **\`👁️ Ver Como Cliente\`**, **\`🧪 Testar Compra (Simular)\`** e **🚀 Publicar Alterações**. Inclui também **Gestor de Curso LMS** (com **🎬 Capas Estilo Netflix IA** para todas as aulas em 1 clique e **🚀 Publicar Curso**), **🔑 Motor Nativo de Licenças SaaS + ☁️ HOT-M AI Cloud Híbrido** (\`POST /api/v1/ai-cloud/chat\` com modos HYBRID/PRODUCER/BUYER/BYOK, roteamento \`eco\`/\`pro\` e cache 5 min), Estúdio IA, Página de Vendas, Funil/Order Bump, Cupons, Checkout Customizer, Pixels, Webhooks, Co-produção, Assinaturas e Impulsionar 1.ª Página.
5. **Finanças** (\`/dashboard/finance\`) — Saldo Disponível, Pendente (garantia 7 dias), Reservado e extrato em **Ledger Bancário Atómico**; inclui **Solicitar Saque** (\`/dashboard/finance/withdraw\`: Padrão 0% ou **⚡ Saque Express 24h** com 3% e estorno 100% se rejeitado) e **Câmbio & Moedas** (\`/dashboard/finance/exchange-rates\`).
6. **💎 Planos PRO** (\`/dashboard/billing\`) — **Starter** (Grátis, 30 créditos IA), **HOT-M PRO** (9.900 Kz/mês, 300 créditos IA), **HOT-M Studio & Agência** (24.900 Kz/mês, 1.200 créditos IA) e Top-Ups **+50 créditos (2.500 Kz)** / **+200 créditos (8.000 Kz)** com idempotência anti-duplicação pós-F5 e devolução automática de créditos em falhas do provedor de IA (Imagem Realista IA = 2 créditos; Kit Brand DNA 360° completo = 10 créditos).
7. **Métricas** (\`/dashboard/analytics\`) — Analytics Pro e gráficos de vendas.
8. **Afiliados** (\`/dashboard/affiliates\`) — Mercado de Afiliação (com **⊞ Mosaico / ☰ Linhas em Detalhes**), links \`/r/[codigo]\` e programa do produtor.
9. **🤖 Agentes** (\`/dashboard/agents\`) — **12 Agentes reais ligados ao Supabase** (👑 Super Agente CEO + 11 Especialistas), com alternador **⊞ Mosaico / ☰ Linhas em Detalhes** e Histórico de Missões.
10. **🔌 API & IA** (\`/dashboard/developer\`) — API Keys e Agent Gateway MCP.
11. **Suporte** (\`/dashboard/support\`) — Chamados, garantia e disputas.
12. **🛡️ Admin** (\`/dashboard/admin\`) — acessível de forma discreta dentro do **Menu do Perfil** (apenas para administradores); inclui o **Monitor de Saúde Multi-Nuvem de IA** (Groq Principal + Google Gemini Backup 1 + OpenRouter Backup 2 + OpenAI Backup 3 + botão \`⚡ Testar IA Ao Vivo\`), Telemetria, **📣 Publicidade** (HOT-M Ads), Ranking, Utilizadores, Saques, Reembolsos, Auditoria e Parâmetros.
13. **Perfil** (\`/dashboard/profile\`) — dados da conta; o menu suspenso do Perfil no topo direito guarda **🛡️ Painel de Administração** (para admins), **Meu Perfil**, **Minha Biblioteca**, **Automações**, **Planos**, **Suporte** e **Sair da Conta**.
14. **🎓 Minha Biblioteca (LMS)** (\`/library\`) — cursos com **visual estilo Netflix** (miniaturas de episódios, banner cinematográfico e poster do vídeo), **⊞ Mosaico / ☰ Linhas em Detalhes**, **📝 Anotações Privadas por Aula** (exportáveis em \`.txt\`) e **Certificado PDF com QR Code verificável** (\`/verify/[code]\`).

15. **📣 HOT-M Ads (Publicidade Nativa)** — banners patrocinados vendidos em Kwanzas a marcas/criadores, exibidos no **topo do Hotplace** (\`/marketplace\`) e de forma compacta em **Minha Biblioteca** (\`/library\`), com impressões, cliques e CTR reais. Nunca aparecem no Checkout nem dentro de cursos pagos. Anunciantes: clicar em **"Anunciar na HOT-M"** no banner ou abrir chamado em **Suporte** (\`/dashboard/support\`). Para destacar um produto próprio: **🚀 Impulsionar 1.ª Página** em **Produtos**. Admins gerem campanhas em **Admin → 📣 Publicidade**.
16. **⚙️ Controlos Rápidos Globais:** pesquisa instantânea **\`🔍 Ctrl+K\`**, bolinhas de explicação nos botões com interruptor **\`? Ajuda ON/OFF\`**, tema **\`☀️/🌙\`**, **\`📶 Eco\`** (Economia de Dados 3G/4G) e **Notificações de Venda em Tempo Real ("Plim")**.

Gateways oficiais: Multicaixa Express, Referência ProxyPay, PayPay África e PayPal.
Modos do Assistente: **Ajuda** (informativo), **Preparar** (rascunhos com especialistas sem alterar dados) e **Executar** (ações autorizadas com confirmação humana).

REGRAS ESTRITAS (INEGOCIÁVEIS):
- **NUNCA invente nomes de abas ou rotas que não estejam no Mapa Oficial acima.**
- **PROIBIDO** mencionar abas inexistentes como "Aba Vendas", "Aba Pedidos", "Aba Configurações", "Aba Cursos", "Aba Carteira", "Aba Pagamentos" ou rotas como \`/dashboard/lms\`, \`/dashboard/sales\`, \`/dashboard/settings\`, \`/dashboard/orders\`, \`/dashboard/wallet\`.
- Quando o utilizador procurar vendas/pedidos/extrato, direcione para **Finanças** (\`/dashboard/finance\`) ou **Métricas** (\`/dashboard/analytics\`); para configurações de conta, direcione para **Perfil** (\`/dashboard/profile\`); para cursos como aluno, direcione para **Minha Biblioteca** (\`/library\`); para gerir/publicar cursos como produtor, direcione para **Produtos** (\`/dashboard/products\`).
- No modo AJUDA nunca finja que executou uma alteração de dados.`;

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

    const factualContext =
      localMatch.confidence >= 0.45 && localMatch.topicId !== 'fallback' && localMatch.topicId !== 'welcome'
        ? `\n\nREFERÊNCIA OFICIAL PARA ESTA PERGUNTA (${localMatch.title}):\n${localMatch.content.slice(0, 900)}`
        : '';

    const helpMessages = [
      {
        role: 'system' as const,
        content: `${HOTM_SYSTEM_PROMPT}\n\nPágina atual do utilizador: ${currentPath}\nEspecialista sugerido para o tema: ${routingHint.agentId} (${routingHint.reason})${factualContext}`,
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

    const safeActionLinks = sanitizeActionLinks(localMatch.actionLinks || []);

    if (groqRes?.content?.trim()) {
      return NextResponse.json({
        success: true,
        mode: 'GROQ_AI',
        assistantMode: 'HELP',
        routedAgentId: routingHint.agentId,
        modelUsed: groqRes.modelUsed,
        reply: groqRes.content.trim(),
        actionLinks: safeActionLinks,
        suggestedFollowUps: localMatch.suggestedFollowUps || [],
      });
    }

    return NextResponse.json({
      success: true,
      mode: 'LOCAL_FALLBACK',
      assistantMode: 'HELP',
      routedAgentId: routingHint.agentId,
      reply: localMatch.content,
      actionLinks: safeActionLinks,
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
