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
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Hotm-Api-Key',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request) {
  const auth = await authenticateAgentApiKeyRequest(request);
  if (!auth.ok) {
    return NextResponse.json(
      {
        success: false,
        error: auth.error,
        availableTools: HOTM_AUTONOMOUS_TOOLS,
      },
      { status: auth.status, headers: CORS_HEADERS }
    );
  }

  return NextResponse.json(
    {
      success: true,
      authenticatedAs: {
        userId: auth.principal.userId,
        fullName: auth.principal.fullName,
        email: auth.principal.email,
        keyName: auth.principal.keyName,
        scopes: auth.principal.scopes,
      },
      tools: HOTM_AUTONOMOUS_TOOLS,
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(request: Request) {
  const auth = await authenticateAgentApiKeyRequest(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: CORS_HEADERS }
    );
  }

  try {
    const body = (await request.json()) as {
      tool?: string;
      arguments?: Record<string, unknown>;
    };

    const toolName = String(body.tool || '').trim();
    if (!toolName) {
      return NextResponse.json(
        {
          success: false,
          error: 'Informe o campo "tool" (ex: "hotm_create_and_publish_ebook") e "arguments".',
          availableTools: HOTM_AUTONOMOUS_TOOLS.map((t) => t.name),
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const result = await executeAutonomousTool({
      principal: auth.principal,
      toolName,
      args:
        body.arguments && typeof body.arguments === 'object'
          ? body.arguments
          : {},
    });

    return NextResponse.json(
      {
        success: true,
        tool: toolName,
        executedAt: new Date().toISOString(),
        result,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao executar ação autónoma';
    const status = message.includes('FORBIDDEN_SCOPE') ? 403 : 400;
    return NextResponse.json(
      { success: false, error: message },
      { status, headers: CORS_HEADERS }
    );
  }
}
