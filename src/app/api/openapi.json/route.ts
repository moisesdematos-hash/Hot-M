import { NextResponse } from 'next/server';
import { HOTM_AUTONOMOUS_TOOLS } from '@/modules/agents/autonomous-gateway-service';

export async function GET() {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app').replace(
    /\/$/,
    ''
  );

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'HOT-M Autonomous AI & Creator API (Angola & CPLP)',
      version: '1.0.0',
      description:
        'API oficial para Agentes de IA (Claude, ChatGPT Actions, n8n, Make, Cron 24/7) criarem e-books, cursos no LMS, templates, cupons e links de afiliado na HOT-M em Kwanzas (AOA).',
    },
    servers: [{ url: baseUrl, description: 'Produção HOT-M' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'hotm_sk_live_...',
          description: 'Chave gerada em /dashboard/developer na sua conta HOT-M',
        },
      },
    },
    security: [{ BearerAuth: [] }],
    paths: {
      '/api/v1/agent-gateway': {
        get: {
          operationId: 'listAutonomousToolsAndAccount',
          summary: 'Lista ferramentas autónomas disponíveis e valida a chave de API',
          responses: {
            '200': {
              description: 'Chave autenticada e lista de ferramentas retornada',
            },
          },
        },
        post: {
          operationId: 'executeHotmAutonomousTool',
          summary:
            'Executa uma ferramenta autónoma na HOT-M (criar e-book, criar curso, criar template/agente, afiliar-se ou consultar métricas)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['tool'],
                  properties: {
                    tool: {
                      type: 'string',
                      enum: HOTM_AUTONOMOUS_TOOLS.map((t) => t.name),
                      description: 'Nome da ferramenta autónoma a executar',
                    },
                    arguments: {
                      type: 'object',
                      description:
                        'Argumentos específicos da ferramenta escolhida (consulte GET /api/v1/agent-gateway ou /api/v1/mcp)',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Resultado estruturado da execução na HOT-M',
            },
          },
        },
      },
      '/api/v1/marketplace': {
        get: {
          operationId: 'browsePublicMarketplace',
          summary: 'Consulta pública do catálogo HotPlace (sem necessidade de autenticação)',
          security: [],
          responses: {
            '200': {
              description: 'Catálogo público de infoprodutos em Angola & CPLP',
            },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
