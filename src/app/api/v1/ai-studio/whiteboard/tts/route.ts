import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { VoiceLocaleEnum, type VoiceLocale } from '@/modules/whiteboard-studio/types';
import { prepareTextForNaturalSpeech } from '@/modules/whiteboard-studio/speech-sanitizer';

export const runtime = 'nodejs';

const DEFAULT_NEURAL_VOICE_BY_LOCALE: Record<VoiceLocale, string> = {
  'pt-AO': 'pt-PT-DuarteNeural',
  'pt-PT': 'pt-PT-RaquelNeural',
  'pt-BR': 'pt-BR-ThalitaMultilingualNeural',
  'en-US': 'en-US-JennyNeural',
  'es-ES': 'es-ES-ElviraNeural',
  'fr-FR': 'fr-FR-DeniseNeural',
};

/**
 * Mapeamento dos presets de voz HD Lusófona (Angola, Portugal, Brasil)
 * para as vozes neurais de estúdio de maior fidelidade (24kHz 96kbps MP3).
 */
const PRESET_TO_NEURAL_VOICE: Record<string, { voice: string; rateOffset?: number; pitchOffset?: number }> = {
  'ao-duarte': { voice: 'pt-PT-DuarteNeural', rateOffset: -0.02, pitchOffset: -0.01 },
  'ao-raquel': { voice: 'pt-PT-RaquelNeural', rateOffset: -0.02, pitchOffset: 0 },
  'pt-PT-DuarteNeural': { voice: 'pt-PT-DuarteNeural' },
  'pt-PT-RaquelNeural': { voice: 'pt-PT-RaquelNeural' },
  'pt-BR-ThalitaMultilingualNeural': { voice: 'pt-BR-ThalitaMultilingualNeural' },
  'pt-BR-FranciscaNeural': { voice: 'pt-BR-FranciscaNeural' },
  'pt-BR-AntonioNeural': { voice: 'pt-BR-AntonioNeural' },
  'en-US-JennyNeural': { voice: 'en-US-JennyNeural' },
  'en-US-GuyNeural': { voice: 'en-US-GuyNeural' },
  'es-ES-ElviraNeural': { voice: 'es-ES-ElviraNeural' },
  'es-ES-AlvaroNeural': { voice: 'es-ES-AlvaroNeural' },
  'fr-FR-DeniseNeural': { voice: 'fr-FR-DeniseNeural' },
  'fr-FR-HenriNeural': { voice: 'fr-FR-HenriNeural' },
};

const TtsRequestSchema = z.object({
  text: z.string().min(2).max(2500),
  locale: VoiceLocaleEnum.default('pt-AO'),
  neuralVoiceId: z.string().optional(),
  rate: z.number().min(0.7).max(1.4).default(1.0),
  pitch: z.number().min(0.8).max(1.2).default(1.0),
});

function formatRatePercent(rate: number): string {
  const pct = Math.round((rate - 1) * 100);
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

function formatPitchHz(pitch: number): string {
  const hz = Math.round((pitch - 1) * 80);
  return hz >= 0 ? `+${hz}Hz` : `${hz}Hz`;
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const authService = new AuthService(supabase);
  const session = await authService.getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = TtsRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Texto ou parâmetros de voz inválidos.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { text, locale, neuralVoiceId, rate, pitch } = parsed.data;
    const cleanSpeechText = prepareTextForNaturalSpeech(text, 2450);
    if (!cleanSpeechText || cleanSpeechText.length < 2) {
      return NextResponse.json({ error: 'Texto vazio após limpeza de símbolos.' }, { status: 400 });
    }

    const presetConfig = neuralVoiceId ? PRESET_TO_NEURAL_VOICE[neuralVoiceId] : undefined;
    const chosenVoice = presetConfig?.voice || DEFAULT_NEURAL_VOICE_BY_LOCALE[locale];
    const effectiveRate = Math.min(1.4, Math.max(0.7, rate + (presetConfig?.rateOffset || 0)));
    const effectivePitch = Math.min(1.2, Math.max(0.8, pitch + (presetConfig?.pitchOffset || 0)));

    const tts = new MsEdgeTTS({
      connectionTimeoutMs: 10000,
      synthesisTimeoutMs: 25000,
    });

    try {
      await tts.setMetadata(chosenVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(cleanSpeechText, {
        rate: formatRatePercent(effectiveRate),
        pitch: formatPitchHz(effectivePitch),
      });

      const chunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        audioStream.on('data', (chunk: Buffer | Uint8Array) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        audioStream.on('end', () => resolve());
        audioStream.on('error', (err: Error) => reject(err));
      });

      const mp3Buffer = Buffer.concat(chunks);
      if (mp3Buffer.byteLength < 100) {
        throw new Error('Áudio neural vazio retornado pelo motor.');
      }

      const audioDataUrl = `data:audio/mpeg;base64,${mp3Buffer.toString('base64')}`;
      return NextResponse.json({
        audioDataUrl,
        voiceUsed: chosenVoice,
        format: 'mp3',
        bytes: mp3Buffer.byteLength,
      });
    } finally {
      tts.close();
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao sintetizar voz neural HD.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
