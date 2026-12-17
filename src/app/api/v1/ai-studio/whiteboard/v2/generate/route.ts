import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  AiCoreError,
  AiCoreGateway,
  createTrustedAuthIdentity,
  normalizeAiError,
  type TrustedAuthIdentity,
} from '@/modules/ai-core';
import type { GroqChatOptions } from '@/core/ai/groq-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  extractDocxToMarkdown,
  extractPdfToText,
} from '@/modules/ebook-studio/document-importer';
import {
  VoiceLocaleEnum,
  WhiteboardCreationModeEnum,
  WhiteboardStyleIdEnum,
} from '@/modules/whiteboard-studio/types';
import { generateWhiteboardV2Project } from '@/modules/whiteboard-studio/scene-composer';

export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB (alinhado com ebook/import)
const MAX_SOURCE_TEXT_CHARS = 40_000;
const SUPPORTED_UPLOAD_EXTENSIONS = new Set(['pdf', 'docx', 'txt', 'md']);

const optionalUuidSchema = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().uuid().nullable().optional()
);

const titleSchema = z.string().trim().min(2).max(200);
const durationSchema = z.number().finite().min(0.5).max(15);
const aspectRatioSchema = z.enum(['16:9', '9:16', '1:1']);

function validateUploadedFileSignature(ext: string, buffer: Buffer): string | null {
  if (buffer.length === 0) {
    return 'O ficheiro enviado está vazio.';
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return 'O ficheiro excede o tamanho máximo permitido de 15 MB.';
  }

  if (ext === 'pdf') {
    const isPdfHeader = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!isPdfHeader) {
      return 'Conteúdo incompatível com formato PDF (assinatura %PDF- ausente).';
    }
    return null;
  }

  if (ext === 'docx') {
    const isZipHeader =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
        (buffer[2] === 0x05 && buffer[3] === 0x06) ||
        (buffer[2] === 0x07 && buffer[3] === 0x08));
    if (!isZipHeader) {
      return 'Conteúdo incompatível com formato DOCX (assinatura ZIP/PK ausente).';
    }
    return null;
  }

  if (ext === 'txt' || ext === 'md') {
    const hasNulByte = buffer.includes(0x00);
    const isPdf = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04;
    const isPng =
      buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (hasNulByte || isPdf || isZip || isPng) {
      return 'Conteúdo binário incompatível com ficheiro de texto (TXT/MD).';
    }
    return null;
  }

  return `Formato .${ext.toUpperCase()} não suportado. Use PDF, DOCX, MD ou TXT.`;
}

const jsonPayloadSchema = z.object({
  creationMode: WhiteboardCreationModeEnum.default('IDEA'),
  title: titleSchema,
  topic: z.string().trim().min(2).max(240).optional(),
  sourceText: z.string().max(MAX_SOURCE_TEXT_CHARS).optional(),
  styleId: WhiteboardStyleIdEnum.optional(),
  aspectRatio: aspectRatioSchema.optional().default('16:9'),
  voiceLocale: VoiceLocaleEnum.optional().default('pt-PT'),
  targetDurationMinutes: durationSchema.optional().default(2),
  presenterName: z.string().max(120).optional(),
  productId: optionalUuidSchema,
  projectId: optionalUuidSchema,
  studioProjectId: optionalUuidSchema,
});

function buildGatewayExecutor(params: {
  identity: TrustedAuthIdentity;
  db: SupabaseClient;
  productId: string | null;
  projectId: string | null;
  mode: string;
}) {
  return async (llmOpts: GroqChatOptions): Promise<{ content: string } | null> => {
    try {
      const gatewayResult = await AiCoreGateway.execute(
        {
          module: 'whiteboard-studio',
          operation: 'WHITEBOARD_GENERATION',
          messages: llmOpts.messages,
          temperature: llmOpts.temperature,
          maxTokens: llmOpts.maxTokens,
          jsonMode: llmOpts.jsonMode,
          productId: params.productId,
          projectId: params.projectId,
          metadata: { route: 'whiteboard/v2/generate', mode: params.mode },
        },
        {
          identity: params.identity,
          supabaseClient: params.db,
          creditsConsumed: 0,
        }
      );
      return { content: gatewayResult.content };
    } catch (gatewayErr: unknown) {
      const normalized = normalizeAiError(gatewayErr);
      // Fallback local COMPOSER_ENGINE permitido APENAS em indisponibilidade ou timeout do fornecedor
      if (normalized.code === 'PROVIDER_UNAVAILABLE' || normalized.code === 'PROVIDER_TIMEOUT') {
        return null;
      }
      // Erros de segurança, autorização, validação ou inesperados NUNCA acionam fallback
      throw normalized;
    }
  };
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: authData }, session] = await Promise.all([
      supabase.auth.getUser(),
      new AuthService(supabase).getCurrentSession(),
    ]);

    const authenticatedUserId = authData?.user?.id ?? null;
    if (!authenticatedUserId || !session || session.id !== authenticatedUserId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const db = getAdminOrFallbackClient(supabase);
    const identity = createTrustedAuthIdentity({
      userId: authenticatedUserId,
      roles: session.roles,
      authSource: 'SUPABASE_AUTH',
    });

    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Ficheiro PDF, DOCX, MD ou TXT obrigatório.' }, { status: 400 });
      }

      const ext = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() || '' : '';
      if (!ext || !SUPPORTED_UPLOAD_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          { error: `Formato ${ext ? `.${ext.toUpperCase()}` : 'desconhecido'} não suportado. Use PDF, DOCX, MD ou TXT.` },
          { status: 400 }
        );
      }

      if (file.size === 0) {
        return NextResponse.json({ error: 'O ficheiro enviado está vazio.' }, { status: 400 });
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'O ficheiro excede o tamanho máximo permitido de 15 MB.' },
          { status: 400 }
        );
      }

      // Validação dos campos FormData equivalente ao contrato JSON
      const rawProductId = formData.get('productId');
      const rawProjectId = formData.get('projectId');
      const rawStudioProjectId = formData.get('studioProjectId');
      const parsedProductId = optionalUuidSchema.safeParse(
        typeof rawProductId === 'string' ? rawProductId.trim() : rawProductId === null ? undefined : '__invalid__'
      );
      const parsedProjectId = optionalUuidSchema.safeParse(
        typeof rawProjectId === 'string' ? rawProjectId.trim() : rawProjectId === null ? undefined : '__invalid__'
      );
      const parsedStudioProjectId = optionalUuidSchema.safeParse(
        typeof rawStudioProjectId === 'string'
          ? rawStudioProjectId.trim()
          : rawStudioProjectId === null
          ? undefined
          : '__invalid__'
      );
      if (!parsedProductId.success || !parsedProjectId.success || !parsedStudioProjectId.success) {
        return NextResponse.json(
          { error: 'Identificadores de produto ou projeto inválidos.' },
          { status: 400 }
        );
      }

      const rawTitleField = formData.get('title');
      if (rawTitleField !== null && typeof rawTitleField !== 'string') {
        return NextResponse.json({ error: 'Título inválido.' }, { status: 400 });
      }
      const candidateTitle =
        typeof rawTitleField === 'string' && rawTitleField.length > 0
          ? rawTitleField
          : file.name.replace(/\.(pdf|docx|txt|md)$/i, '').replace(/[_-]+/g, ' ');
      const parsedTitle = titleSchema.safeParse(candidateTitle);
      if (!parsedTitle.success) {
        return NextResponse.json(
          { error: 'Título inválido: deve ter entre 2 e 200 caracteres.' },
          { status: 400 }
        );
      }

      const rawStyleField = formData.get('styleId');
      let validatedStyleId: z.infer<typeof WhiteboardStyleIdEnum> | undefined;
      if (rawStyleField !== null && String(rawStyleField).trim() !== '') {
        const parsedStyle = WhiteboardStyleIdEnum.safeParse(String(rawStyleField).trim());
        if (!parsedStyle.success) {
          return NextResponse.json({ error: 'Estilo visual inválido.' }, { status: 400 });
        }
        validatedStyleId = parsedStyle.data;
      }

      const rawDurationField = formData.get('targetDurationMinutes');
      let validatedDuration = 3;
      if (rawDurationField !== null && String(rawDurationField).trim() !== '') {
        const numDuration = Number(String(rawDurationField).trim());
        const parsedDuration = durationSchema.safeParse(numDuration);
        if (!parsedDuration.success) {
          return NextResponse.json(
            { error: 'Duração alvo inválida: deve ser um número entre 0.5 e 15 minutos.' },
            { status: 400 }
          );
        }
        validatedDuration = parsedDuration.data;
      }

      const rawSourceTextField = formData.get('sourceText');
      if (rawSourceTextField !== null && typeof rawSourceTextField === 'string' && rawSourceTextField.length > MAX_SOURCE_TEXT_CHARS) {
        return NextResponse.json(
          { error: 'O campo sourceText excede o limite máximo de 40.000 caracteres.' },
          { status: 400 }
        );
      }

      const rawAspectRatio = formData.get('aspectRatio');
      let validatedAspectRatio: z.infer<typeof aspectRatioSchema> | undefined;
      if (rawAspectRatio !== null && String(rawAspectRatio).trim() !== '') {
        const parsedAspect = aspectRatioSchema.safeParse(String(rawAspectRatio).trim());
        if (!parsedAspect.success) {
          return NextResponse.json({ error: 'Proporção de ecrã inválida.' }, { status: 400 });
        }
        validatedAspectRatio = parsedAspect.data;
      }

      const rawVoiceLocale = formData.get('voiceLocale');
      let validatedVoiceLocale: z.infer<typeof VoiceLocaleEnum> | undefined;
      if (rawVoiceLocale !== null && String(rawVoiceLocale).trim() !== '') {
        const parsedLocale = VoiceLocaleEnum.safeParse(String(rawVoiceLocale).trim());
        if (!parsedLocale.success) {
          return NextResponse.json({ error: 'Idioma de narração inválido.' }, { status: 400 });
        }
        validatedVoiceLocale = parsedLocale.data;
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const signatureError = validateUploadedFileSignature(ext, buffer);
      if (signatureError) {
        return NextResponse.json({ error: signatureError }, { status: 400 });
      }

      let extractedText = '';
      try {
        if (ext === 'docx') {
          extractedText = await extractDocxToMarkdown(buffer);
        } else if (ext === 'pdf') {
          extractedText = extractPdfToText(buffer);
        } else {
          extractedText = buffer.toString('utf-8');
        }
      } catch {
        return NextResponse.json(
          { error: 'Não foi possível extrair texto válido do ficheiro enviado. Verifique se não está corrompido.' },
          { status: 400 }
        );
      }

      if (!extractedText.trim()) {
        return NextResponse.json(
          { error: 'O ficheiro enviado não contém texto legível.' },
          { status: 400 }
        );
      }

      if (extractedText.length > MAX_SOURCE_TEXT_CHARS) {
        return NextResponse.json(
          { error: 'O texto extraído excede o limite máximo de 40.000 caracteres.' },
          { status: 400 }
        );
      }

      const resolvedProjectId = parsedProjectId.data ?? parsedStudioProjectId.data ?? null;

      const result = await generateWhiteboardV2Project(
        {
          creationMode: 'DOCUMENT',
          title: parsedTitle.data,
          topic: parsedTitle.data,
          sourceText: extractedText,
          styleId: validatedStyleId,
          aspectRatio: validatedAspectRatio,
          voiceLocale: validatedVoiceLocale,
          targetDurationMinutes: validatedDuration,
        },
        {
          executeLlm: buildGatewayExecutor({
            identity,
            db,
            productId: parsedProductId.data ?? null,
            projectId: resolvedProjectId,
            mode: 'DOCUMENT',
          }),
        }
      );

      return NextResponse.json({
        success: true,
        ...result,
        extractedChars: extractedText.length,
      });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Corpo JSON inválido para gerar projeto Whiteboard 2.0' },
        { status: 400 }
      );
    }

    const parsed = jsonPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para gerar projeto Whiteboard 2.0' },
        { status: 400 }
      );
    }

    const { productId, projectId, studioProjectId, ...v2Input } = parsed.data;
    const result = await generateWhiteboardV2Project(
      {
        ...v2Input,
        topic: v2Input.topic || v2Input.title,
      },
      {
        executeLlm: buildGatewayExecutor({
          identity,
          db,
          productId: productId ?? null,
          projectId: projectId ?? studioProjectId ?? null,
          mode: v2Input.creationMode,
        }),
      }
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: unknown) {
    const normalized = err instanceof AiCoreError ? err : normalizeAiError(err);
    const publicErr = normalized.toPublicError();
    const status =
      normalized.code === 'AUTHENTICATION_ERROR'
        ? 401
        : normalized.code === 'AUTHORIZATION_ERROR'
        ? 403
        : normalized.code === 'VALIDATION_ERROR' || normalized.code === 'POLICY_VIOLATION'
        ? 400
        : 500;
    return NextResponse.json({ error: publicErr.message, code: publicErr.code }, { status });
  }
}
