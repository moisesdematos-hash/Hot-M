import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getServerEnv } from '@/core/config/env';
import { AuthService } from '@/modules/auth/auth-service';
import {
  ALL_AGENT_SCOPES,
  generateSignedAgentApiKey,
  type AgentApiScope,
  type StoredAgentApiKeyMeta,
} from '@/core/security/agent-api-keys';

const createKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Informe um nome para identificar o agente (ex: Claude Desktop, n8n 24/7)')
    .max(60),
  scopes: z
    .array(
      z.enum([
        'marketplace:read',
        'products:write',
        'ai_studio:write',
        'affiliates:write',
        'analytics:read',
      ])
    )
    .min(1, 'Selecione pelo menos 1 permissão')
    .optional(),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { data: authData } = await supabase.auth.getUser();
    const meta = (authData?.user?.user_metadata || {}) as Record<string, unknown>;
    const rawKeys = Array.isArray(meta.hotm_agent_api_keys)
      ? (meta.hotm_agent_api_keys as StoredAgentApiKeyMeta[])
      : [];

    const keys = rawKeys.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      createdAt: k.createdAt,
    }));

    return NextResponse.json({
      success: true,
      keys,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao listar chaves de API';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = createKeySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para criação de chave', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { data: authData } = await supabase.auth.getUser();
    const meta = (authData?.user?.user_metadata || {}) as Record<string, unknown>;
    const existingKeys = Array.isArray(meta.hotm_agent_api_keys)
      ? (meta.hotm_agent_api_keys as StoredAgentApiKeyMeta[])
      : [];

    if (existingKeys.length >= 10) {
      return NextResponse.json(
        { error: 'Limite máximo de 10 chaves ativas atingido. Revogue uma chave antiga primeiro.' },
        { status: 400 }
      );
    }

    const env = getServerEnv();
    const keyId = crypto.randomUUID();
    const scopes: AgentApiScope[] = parsed.data.scopes || ALL_AGENT_SCOPES;

    const generated = generateSignedAgentApiKey({
      userId: session.id,
      keyId,
      secret: env.SUPABASE_SERVICE_ROLE_KEY,
    });

    const newEntry: StoredAgentApiKeyMeta = {
      id: keyId,
      name: parsed.data.name,
      prefix: generated.prefix,
      keyHash: generated.keyHash,
      scopes,
      createdAt: new Date().toISOString(),
    };

    const updatedKeys = [newEntry, ...existingKeys];
    const { error: updateErr } = await supabase.auth.updateUser({
      data: {
        hotm_agent_api_keys: updatedKeys,
      },
    });

    if (updateErr) {
      return NextResponse.json(
        { error: `Falha ao registar chave de API: ${updateErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        apiKey: generated.rawToken,
        keyMeta: {
          id: newEntry.id,
          name: newEntry.name,
          prefix: newEntry.prefix,
          scopes: newEntry.scopes,
          createdAt: newEntry.createdAt,
        },
        warning:
          'Guarde esta chave num local seguro agora. Por segurança, ela não voltará a ser exibida por completo.',
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar chave de API';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const keyId = searchParams.get('id');
    if (!keyId) {
      return NextResponse.json({ error: 'Informe o parâmetro id da chave a revogar' }, { status: 400 });
    }

    const { data: authData } = await supabase.auth.getUser();
    const meta = (authData?.user?.user_metadata || {}) as Record<string, unknown>;
    const existingKeys = Array.isArray(meta.hotm_agent_api_keys)
      ? (meta.hotm_agent_api_keys as StoredAgentApiKeyMeta[])
      : [];

    const filtered = existingKeys.filter((k) => k.id !== keyId);
    const { error: updateErr } = await supabase.auth.updateUser({
      data: {
        hotm_agent_api_keys: filtered,
      },
    });

    if (updateErr) {
      return NextResponse.json(
        { error: `Erro ao revogar chave: ${updateErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      revokedId: keyId,
      message: 'Chave revogada imediatamente. Nenhum agente externo poderá mais utilizá-la.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao revogar chave de API';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
