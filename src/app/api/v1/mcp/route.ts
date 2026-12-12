import { NextResponse } from 'next/server';

export const maxDuration = 60;
import { authenticateAgentApiKeyRequest } from '@/core/security/agent-api-keys';
import {
  executeAutonomousTool,
  HOTM_AUTONOMOUS_TOOLS,
} from '@/modules/agents/autonomous-gateway-service';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Hotm-Api-Key, Mcp-Session-Id',
};

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      name: 'hot-m-mcp-server',
      version: '1.0.0',
      protocol: 'MCP Streamable HTTP (JSON-RPC 2.0)',
      description:
        'Servidor MCP Oficial da HOT-M para Claude, Cursor e Agentes Autónomos criarem cursos, e-books, templates e links de afiliado 24/7.',
      authentication: 'Authorization: Bearer hotm_sk_live_...',
      toolsCount: HOTM_AUTONOMOUS_TOOLS.length,
      tools: HOTM_AUTONOMOUS_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        requiredScope: t.requiredScope,
      })),
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(request: Request) {
  let rpc: JsonRpcRequest = {};
  try {
    rpc = (await request.json()) as JsonRpcRequest;
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: JSON inválido' },
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const id = rpc.id ?? null;
  const method = rpc.method || '';

  // Allow MCP handshake & tool discovery after validating the API key
  const auth = await authenticateAgentApiKeyRequest(request);
  if (!auth.ok) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32001,
          message: auth.error,
        },
      },
      { status: auth.status, headers: CORS_HEADERS }
    );
  }

  // Notifications without id (e.g. notifications/initialized) return 202 Accepted per MCP Streamable HTTP spec
  if (method.startsWith('notifications/')) {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }

  if (method === 'initialize') {
    const requestedVersion =
      typeof rpc.params?.protocolVersion === 'string'
        ? rpc.params.protocolVersion
        : '2024-11-05';

    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: requestedVersion,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: 'hot-m-angola-mcp',
            version: '1.0.0',
          },
          instructions: `Autenticado na HOT-M como ${auth.principal.fullName} (${auth.principal.email}). Use as ferramentas hotm_* para criar e-books, cursos, templates ou afiliar-se a produtos em Kwanzas (AOA).`,
        },
      },
      { headers: CORS_HEADERS }
    );
  }

  if (method === 'ping') {
    return NextResponse.json({ jsonrpc: '2.0', id, result: {} }, { headers: CORS_HEADERS });
  }

  if (method === 'tools/list') {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id,
        result: {
          tools: HOTM_AUTONOMOUS_TOOLS.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        },
      },
      { headers: CORS_HEADERS }
    );
  }

  if (method === 'tools/call') {
    const toolName = typeof rpc.params?.name === 'string' ? rpc.params.name : '';
    const toolArgs =
      rpc.params?.arguments && typeof rpc.params.arguments === 'object'
        ? (rpc.params.arguments as Record<string, unknown>)
        : {};

    try {
      const output = await executeAutonomousTool({
        principal: auth.principal,
        toolName,
        args: toolArgs,
      });

      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
            structuredContent: output,
            isError: false,
          },
        },
        { headers: CORS_HEADERS }
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao executar ferramenta HOT-M';
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: `ERRO: ${message}`,
              },
            ],
            isError: true,
          },
        },
        { headers: CORS_HEADERS }
      );
    }
  }

  return NextResponse.json(
    {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${method}`,
      },
    },
    { status: 404, headers: CORS_HEADERS }
  );
}
