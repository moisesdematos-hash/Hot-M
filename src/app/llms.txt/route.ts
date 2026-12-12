import { NextResponse } from 'next/server';
import { HOTM_AUTONOMOUS_TOOLS } from '@/modules/agents/autonomous-gateway-service';

export async function GET() {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app').replace(
    /\/$/,
    ''
  );

  const toolsMarkdown = HOTM_AUTONOMOUS_TOOLS.map(
    (t) => `- \`${t.name}\` (scope: \`${t.requiredScope}\`): ${t.description}`
  ).join('\n');

  const content = `# HOT-M — Plataforma AI-Native de Infoprodutos & Comércio Digital (Angola & CPLP)

> A HOT-M permite criar, animar, publicar e comercializar cursos online, e-books ilustrados, templates, SaaS e agentes de IA com pagamentos via Multicaixa Express, Referência EMIS/ProxyPay, PayPay África e PayPal.

## Operação 100% Autónoma por IA (Claude MCP, ChatGPT Actions, n8n, Cron 24/7)

Qualquer agente de IA autorizado por uma chave \`hotm_sk_live_...\` (criada pelo titular em \`${baseUrl}/dashboard/developer\`) pode operar a conta sem intervenção humana:

- **Servidor MCP Remoto (JSON-RPC 2.0 Streamable HTTP):** \`${baseUrl}/api/v1/mcp\`
- **Gateway REST Autónomo (POST \`{ "tool": "...", "arguments": {...} }\`):** \`${baseUrl}/api/v1/agent-gateway\`
- **Especificação OpenAPI 3.1 (Custom GPT Actions / n8n):** \`${baseUrl}/api/openapi.json\`
- **API Pública da Vitrine HotPlace (CORS aberto):** \`${baseUrl}/api/v1/marketplace\`

## Autenticação para Agentes

Envie o cabeçalho HTTP em todas as requisições MCP ou REST:
\`Authorization: Bearer hotm_sk_live_SUA_CHAVE\`

*(Por segurança financeira, chaves de agentes nunca podem alterar IBAN nem solicitar saques bancários).*

## Ferramentas Autónomas Disponíveis

${toolsMarkdown}
`;

  return new NextResponse(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
