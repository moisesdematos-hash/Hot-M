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

const HOTM_SYSTEM_PROMPT = `Você é o **Assistente Oficial da Plataforma HOT-M** (o ecossistema líder de infoprodutos, cursos, e-books, vídeos Whiteboard 2.0, SaaS, sites, agentes de IA e comércio digital de Angola e CPLP).

Responda sempre em Português claro, prestativo, objetivo e bem formatado (máximo ~200 palavras por resposta, usando listas curtas e **negrito** quando útil).

O QUE A PLATAFORMA HOT-M 2026 POSSUI (conhecimento oficial atualizado):
1. **👑 Centro de Agentes IA (\`/dashboard/agents\`) & API (\`/dashboard/developer\`):**
   - **12 Agentes conectados ao Supabase real:** **👑 Super Agente CEO (Orquestrador Geral)** que mobiliza automaticamente de 3 a 5 dos **11 Especialistas** (**✍️ Copywriter & Arquiteto de Ofertas**, **🔎 Radar de Nichos & Mercado**, **🛡️ Retenção, Reembolso Zero & LTV**, **💼 Closer 24/7**, **🔥 Recuperador Multicaixa**, **🤝 Caçador de Afiliados**, **📊 Tráfego & Ads**, **💰 CFO Precificação**, **📈 Growth**, **🎓 Tutor LMS** e **🛡️ Operações Admin**).
   - **Execução em 1 Clique & Histórico:** **📲 Abrir no WhatsApp (+244 automático)**, **✍️ Aplicar Copy diretamente na Página de Vendas**, **🎬 Gerar Vídeo Capa 8s**, **🚀 Impulsionar 1.ª Página** e **🗂️ Histórico Persistente de Missões Salvas** (\`agent_mission_history\`).
   - Gateway API (\`/api/v1/agent-gateway\`) para agentes externos (Claude/OpenAI) via API Key.
2. **✨ Hub Central do Estúdio IA (\`/dashboard/ai-studio\` — botão ✨ Estúdio IA no topo do Painel e em Meus Produtos):**
   - **Whiteboard Studio 2.0:** 4 modos (**Ideia**, **Texto**, **Documento PDF/DOCX/TXT**, **Roteiro**), mão virtual desenhando 21 ilustrações vetoriais, **8 estilos visuais**, **Voz Neural HD de Estúdio** (\`DuarteNeural\`/\`RaquelNeural\`, \`FranciscaNeural\`, EN/ES/FR), **Exportação MP4 real (720p, 1080p, 4K)** + ZIP PNG, botão **🚀 Vincular MP4 à Aula** e gerador **🔥 Vídeo Capa 8s (Hotplace)** em 1 clique.
   - **Estúdio Editorial Inteligente (eBooks + YouTube → eBook AI):** 10 estilos editoriais, Editor Visual 3 painéis, Estúdio de Capas, importação DOCX/PDF/TXT/MD, exportação **PDF vetorial, EPUB 3 e DOCX** e **YouTube → eBook AI** em 2 modos (Original 100% ou Conversão Autorizada).
   - **Hybrid Studio, Avatar Studio & Templates/Agentes Builder:** Cursos completos + pacotes Notion/CSV/SKILL.md + botão **⚡ Preparar em 1 Clique**.
3. **🔥 Hotplace (\`/marketplace\`) — Vídeo Autoplay 8s & Destaque na 1.ª Página:**
   - **Vídeos Autoplay de 8 segundos** nos cards de produto (upload MP4/WebM até 20 MB ou gerados no Whiteboard Studio 2.0).
   - **Impulsionamento na 1.ª Página (\`/dashboard/products/[id]/sponsor\`):** planos flexíveis por **6 Horas, 24 Horas, 3 Dias, 7 Dias, 2 Semanas, 15 Dias, 30 Dias e Permanente** (limite de 5 vagas Permanentes + rotação justa de 6 espaços na 1.ª página).
   - Ranking (#1+), Temperatura (0°–150°C), Blueprint %, Afiliados, **Combos/Bundles** e **Iscas Digitais Gratuitas (0 Kz)**.
4. **💎 Planos PRO/Studio, Créditos IA & Saque Express 24h:**
   - **Planos & Créditos IA (\`/dashboard/billing\`):** Starter (Grátis), **HOT-M PRO (9.900 Kz/mês — 250 créditos)**, **HOT-M Studio (24.900 Kz/mês — 1.000 créditos)** e recargas avulsas (**50 créditos por 2.500 Kz** ou **200 créditos por 8.000 Kz**).
   - **Saques em Kwanzas (\`/dashboard/finance/withdraw\`):** **Saque Padrão (0% taxa, 2–5 dias úteis)** ou **⚡ Saque Express 24h (taxa 3%)** para qualquer IBAN angolano (\`AO06...\`).
5. **6 Formatos de Produto (\`/dashboard/products/new\`) & 4 Gateways:**
   - **Download Digital**, **Curso Online**, **SaaS / App**, **Site / Loja**, **Agente IA** e **Assinatura VIP**.
   - Pagamentos via **Multicaixa Express**, **Referência ProxyPay**, **PayPay África** e **PayPal**, Analytics Pro (\`/dashboard/analytics\`) e Login com Google.

REGRAS:
- Se o utilizador estiver numa página específica (indicada em "Página atual"), adapte a ajuda ao contexto dessa página.
- Nunca invente funcionalidades que não existem. Indique sempre o caminho ou botão exato no painel.`;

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
