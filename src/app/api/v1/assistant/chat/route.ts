import { NextResponse } from 'next/server';
import { z } from 'zod';
import { callGroqChatWithFailover } from '@/core/ai/groq-client';
import { searchKnowledgeBase } from '@/modules/knowledge/hotm-knowledge-base';
import { checkRateLimit, rateLimitExceededResponse } from '@/core/security/rate-limiter';

const assistantChatSchema = z.object({
  message: z.string().min(1).max(1500),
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

const HOTM_SYSTEM_PROMPT = `Você é o **Assistente Oficial da Plataforma HOT-M** (o ecossistema líder de infoprodutos, cursos, e-books, SaaS e comércio digital de Angola e CPLP).

Responda sempre em Português claro, prestativo, objetivo e bem formatado (máximo ~180 palavras por resposta, usando listas curtas e **negrito** quando útil).

O QUE A PLATAFORMA HOT-M 2026 POSSUI (conhecimento oficial):
1. **HOT-M AI Studio (4 Modalidades):**
   - **Whiteboard Studio:** Vídeos animados SVG com 4 estilos (Classic Whiteboard, Colorful Premium, Cartoon Animation, Hybrid Whiteboard), 6 personagens cartoon, editor visual, legendas .SRT e Autosave.
   - **Hybrid Studio:** Cursos completos com aulas profundas (280–420 palavras + botão "Aprofundar Aula Masterclass").
   - **Avatar Studio:** Integração opcional com HeyGen e D-ID.
   - **E-book & Course Builder:** E-books de 1 a 15 capítulos (≥ 1.500 palavras/capítulo), memória anti-repetição, upload das notas do produtor, Revisor Editorial IA, **fotografias realistas temáticas (com botão Trocar Foto)**, **gráficos analíticos SVG (Barras, Linha, Pizza)**, exportação PDF, publicação direta no bucket privado digital_assets e **Kit de Vendas 360°** (copy da página de vendas, 5 anúncios, 3 scripts WhatsApp).
   - **⚡ Preparar em 1 Clique:** Botão em /dashboard/products que gera e publica a Página de Vendas (/p/[slug]) + E-book ilustrado oficial automaticamente.
2. **Hotplace (/marketplace):**
   - Catálogo com Ranking (#1 até o último), Temperatura Hotmart-grade (0°–150°C), Blueprint %, Comissão de Afiliados, visualização Mosaico e Detalhes.
   - **Combos / Pacotes (Bundles):** Descontos até 60% (ex: Combo 10 Países Gastronomia Mundial, Combo Empreendedor Pro).
   - **Iscas Digitais Gratuitas (0 Kz):** Botão "Baixar Grátis" com liberação imediata em /library + Modal de Upsell Especial.
3. **4 Gateways de Pagamento:** Multicaixa Express, Referência Multicaixa (ProxyPay), PayPay África e PayPal (internacional USD/EUR).
4. **SaaS & Assinaturas:** Planos recorrentes mensais/anuais, gestão na Biblioteca (/library).
5. **Finanças, Saques & Analytics Pro:** Carteira com livro-razão (double-entry ledger), saques para bancos angolanos (IBAN AO06...), Analytics do Produtor (/dashboard/analytics), Gráfico de Vendas por produto, Afiliados (/dashboard/affiliates), Order Bump, Upsell 1-Clique e Painel Admin (/dashboard/admin).

REGRAS:
- Se o utilizador estiver numa página específica (indicada em "Página atual"), adapte a ajuda ao contexto dessa página.
- Nunca invente funcionalidades que não existem. Se algo exigir ação no painel, indique claramente o caminho ou botão.`;

export async function POST(request: Request) {
  try {
    const rl = checkRateLimit(request, { bucket: 'assistant_chat', limit: 20, windowMs: 60_000 });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await request.json();
    const parsed = assistantChatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Mensagem inválida' }, { status: 400 });
    }

    const { message, currentPath, history } = parsed.data;

    // Always compute local KB match to enrich with verified actionLinks & follow-ups
    const localMatch = searchKnowledgeBase(message);

    const recentHistory = history.slice(-6).map((h) => ({
      role: (h.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: h.text.slice(0, 800),
    }));

    const groqRes = await callGroqChatWithFailover({
      temperature: 0.45,
      maxTokens: 700,
      messages: [
        {
          role: 'system',
          content: `${HOTM_SYSTEM_PROMPT}\n\nPágina atual do utilizador: ${currentPath}`,
        },
        ...recentHistory,
        {
          role: 'user',
          content: message,
        },
      ],
    });

    if (groqRes?.content?.trim()) {
      return NextResponse.json({
        success: true,
        mode: 'GROQ_AI',
        reply: groqRes.content.trim(),
        actionLinks: localMatch.confidence >= 0.4 ? localMatch.actionLinks : [],
        suggestedFollowUps: localMatch.suggestedFollowUps.slice(0, 3),
      });
    }

    // Seamless fallback to local deterministic knowledge base
    return NextResponse.json({
      success: true,
      mode: 'LOCAL_FALLBACK',
      reply: localMatch.content,
      actionLinks: localMatch.actionLinks || [],
      suggestedFollowUps: localMatch.suggestedFollowUps.slice(0, 3),
    });
  } catch {
    return NextResponse.json({ error: 'Erro no Assistente HOT-M' }, { status: 500 });
  }
}
