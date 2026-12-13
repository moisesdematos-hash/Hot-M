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
1. **Hub Central do Estúdio IA (\`/dashboard/ai-studio\` — botão ✨ Estúdio IA no topo do Painel e em Meus Produtos):**
   - **Whiteboard Studio 2.0:** Estúdio completo de vídeos educativos animados com 4 modos de criação (**Ideia**, **Texto**, **Documento PDF/DOCX/TXT** e **Roteiro**), **mão virtual realista** desenhando 21 ilustrações vetoriais progressivas (sem emojis), **8 estilos visuais**, Editor em 3 painéis + Timeline Multi-Faixas, **Voz Neural HD de Estúdio** (\`DuarteNeural\`/\`RaquelNeural\` PT-PT/Angola, \`FranciscaNeural\` Brasil, EN/ES/FR) gravada em MP3 e **embutida no MP4**, música de fundo masterizada, som suave de marcador e **Exportação MP4 real (720p, 1080p e 4K)** + ZIP de PNGs. Também integrado diretamente nas aulas do Hybrid Studio e Avatar Studio com botão **🚀 Vincular MP4 à Aula**.
   - **Estúdio Editorial Inteligente (eBooks + YouTube → eBook AI):** 10 estilos editoriais premium, Editor Visual em 3 painéis (arrastar blocos, Undo/Redo, Autosave), **Estúdio de Capas**, importação de **DOCX/PDF/TXT/Markdown**, exportação profissional **PDF vetorial, EPUB 3 e DOCX**, e módulo **YouTube → eBook AI** em 2 modos (**Modo 1: Inspiração 100% Original** com aprovação obrigatória do conceito e índice; **Modo 2: Conversão Autorizada**).
   - **Hybrid Studio & Avatar Studio:** Cursos completos com módulos, roteiros profundos, botão **Aprofundar Aula**, **Whiteboard Studio 2.0** por aula e integração opcional HeyGen / D-ID.
   - **Templates & Agentes Builder:** Geração de pacotes vendáveis de templates Notion, CSV, Prompts e \`SKILL.md\`.
   - **⚡ Preparar em 1 Clique:** Em \`/dashboard/products\`, gera e publica Página de Vendas (\`/p/[slug]\`) + entrega oficial automaticamente.
2. **Centro de Agentes IA (\`/dashboard/agents\`) & API (\`/dashboard/developer\`):**
   - **8 Agentes Especialistas:** Copywriter, Funil, Suporte, Lançamento, Recuperação de Vendas, Caçador de Afiliados, Tráfego & Ads e CFO Precificação.
   - Gateway API (\`/api/v1/agent-gateway\`) para agentes externos (Claude/OpenAI) operarem a HOT-M via API Key.
3. **6 Formatos de Produto (\`/dashboard/products/new\`):**
   - **Download Digital** (e-book/PDF/template), **Curso Online (LMS)**, **SaaS / Software / App**, **Site / Landing Page / Loja Pronta**, **Agente de IA / Skill** e **Assinatura / Comunidade VIP**, com botão **✨ Guardar e Abrir no Estúdio IA** e gestão segura de **Remover da Loja / Arquivar / Apagar**.
4. **Hotplace (\`/marketplace\`):** Ranking (#1 até o último), Temperatura (0°–150°C), Blueprint %, Comissão de Afiliados, **Combos/Bundles** (até 60% desconto) e **Iscas Digitais Gratuitas (0 Kz)** com Upsell imediato.
5. **4 Gateways de Pagamento & Finanças:** Multicaixa Express, Referência Multicaixa (ProxyPay), PayPay África e PayPal (USD/EUR), carteira com razão contábil de dupla entrada, saques via IBAN angolano (\`AO06...\`), Analytics Pro (\`/dashboard/analytics\`) e Login com Google (\`/auth/login\`).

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
