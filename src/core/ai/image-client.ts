/**
 * Centralized Multi-Cloud Realistic Image Generator (HOT-M)
 *
 * Failover order:
 * 1. OpenRouter (OPENROUTER_API_KEY) -> Gemini Flash Image / Flux / GPT Image
 * 2. Google Gemini native API (GEMINI_API_KEY) -> gemini-2.5-flash-image / imagen-3.0
 * 3. OpenAI native API (OPENAI_API_KEY) -> gpt-image-1-mini / dall-e-3
 */

import { callGroqChatWithFailover } from '@/core/ai/groq-client';

export type AiImagePurpose =
  | 'EBOOK_COVER'
  | 'EBOOK_CHAPTER'
  | 'PRODUCT_COVER'
  | 'AD_CREATIVE'
  | 'MOCKUP_3D'
  | 'SALES_BANNER';

export type AiImageStyle =
  | 'PHOTOREALISTIC'
  | 'EDITORIAL'
  | 'MODERN_3D'
  | 'ILLUSTRATION';

export type AiImageCulture = 'ANGOLA_AFRICA' | 'CPLP' | 'GLOBAL';

export type AiImageAspectRatio = '16:9' | '3:4' | '1:1' | '4:5';

export interface GenerateRealisticImageInput {
  subject: string;
  context?: string;
  purpose: AiImagePurpose;
  style?: AiImageStyle;
  culture?: AiImageCulture;
  aspectRatio?: AiImageAspectRatio;
  brandDnaDirective?: string;
}

export interface GeneratedImageResult {
  buffer: Buffer;
  mimeType: string;
  extension: string;
  providerUsed: 'OPENROUTER' | 'GEMINI' | 'OPENAI';
  modelUsed: string;
  refinedPrompt: string;
}

const IMAGE_TIMEOUT_MS = 38_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = IMAGE_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function getStyleDirective(style: AiImageStyle): string {
  switch (style) {
    case 'EDITORIAL':
      return 'luxury magazine editorial photography, dramatic studio lighting, shallow depth of field, rich color grading, shot on Hasselblad medium format';
    case 'MODERN_3D':
      return 'ultra-clean 3D isometric studio render, soft octane lighting, tactile matte and glass materials, premium SaaS and digital product aesthetic';
    case 'ILLUSTRATION':
      return 'high-end modern editorial illustration, refined textures, cohesive color harmony, contemporary publishing art style';
    case 'PHOTOREALISTIC':
    default:
      return 'ultra-realistic commercial photography, natural cinematic lighting, crisp focus, authentic modern African and global cosmopolitan aesthetic, 8k DSLR clarity';
  }
}

function getCultureDirective(culture: AiImageCulture): string {
  switch (culture) {
    case 'CPLP':
      return 'modern Lusophone (Portugal & Brazil) contemporary lifestyle and professional aesthetic, warm natural daylight';
    case 'GLOBAL':
      return 'international cosmopolitan corporate and Silicon Valley executive aesthetic, diverse global setting';
    case 'ANGOLA_AFRICA':
    default:
      return 'authentic modern Angolan and cosmopolitan African professionals and contemporary Luanda-inspired architectural warmth, confident and aspirational';
  }
}

function getPurposeDirective(purpose: AiImagePurpose, aspectRatio: AiImageAspectRatio): string {
  switch (purpose) {
    case 'EBOOK_COVER':
      return `vertical book cover background artwork (${aspectRatio}), strong visual centerpiece with clean breathing room at top and bottom for typography, NO text, NO letters, NO words, NO watermarks`;
    case 'EBOOK_CHAPTER':
      return `wide editorial chapter header image (${aspectRatio}), visual storytelling directly illustrating the concept, NO text, NO letters, NO watermarks`;
    case 'MOCKUP_3D':
      return `photorealistic 3D product presentation mockup (${aspectRatio}): sleek physical hardcover book or modern laptop/tablet resting on a luxury minimalist desk with dramatic rim lighting and soft bokeh, blank clean screen/cover art, NO readable text, NO letters, NO watermarks`;
    case 'SALES_BANNER':
      return `cinematic wide hero banner for a premium sales page (${aspectRatio}), rich visual depth with clean dark-friendly negative space on the left side for headline overlay, NO text, NO letters, NO watermarks`;
    case 'PRODUCT_COVER':
      return `high-converting digital product showcase thumbnail (${aspectRatio}), vibrant clean composition, eye-catching focal subject, NO text, NO letters, NO logos, NO watermarks`;
    case 'AD_CREATIVE':
    default:
      return `scroll-stopping social media ad visual (${aspectRatio}), strong emotional hook, bold contrast, clean focal point with space for ad copy overlay, NO text, NO letters, NO watermarks`;
  }
}

export async function createBrandDnaDirective(params: {
  subject: string;
  context?: string;
  style?: AiImageStyle;
  culture?: AiImageCulture;
}): Promise<string> {
  const style = params.style ?? 'PHOTOREALISTIC';
  const culture = params.culture ?? 'ANGOLA_AFRICA';
  const fallback = `Cohesive luxury brand visual system: ${getStyleDirective(style)}, ${getCultureDirective(culture)}, consistent warm amber-gold and deep slate color grading.`;

  try {
    const res = await callGroqChatWithFailover({
      preferredModel: 'llama-3.1-8b-instant',
      temperature: 0.45,
      maxTokens: 110,
      timeoutMs: 7000,
      messages: [
        {
          role: 'system',
          content:
            'You are a creative director defining a unified visual Brand DNA (max 45 words in English). Specify ONE cohesive color palette, lighting mood, texture/material language, and camera look so multiple generated visuals look like one single agency campaign. Output ONLY the Brand DNA sentence.',
        },
        {
          role: 'user',
          content: `Product/Book: ${params.subject}\nContext: ${(params.context || '').slice(0, 300)}\nStyle: ${style}\nCulture: ${getCultureDirective(culture)}`,
        },
      ],
    });
    const text = res?.content?.trim().replace(/^["']|["']$/g, '');
    if (text && text.length >= 20) return text;
  } catch {
    // Fallback
  }
  return fallback;
}

async function refineVisualPrompt(input: GenerateRealisticImageInput): Promise<string> {
  const style = input.style ?? 'PHOTOREALISTIC';
  const culture = input.culture ?? 'ANGOLA_AFRICA';
  const aspectRatio = input.aspectRatio ?? (input.purpose === 'EBOOK_COVER' ? '3:4' : '16:9');
  const styleDirective = getStyleDirective(style);
  const cultureDirective = getCultureDirective(culture);
  const purposeDirective = getPurposeDirective(input.purpose, aspectRatio);
  const dnaBlock = input.brandDnaDirective ? ` Brand DNA: ${input.brandDnaDirective}.` : '';

  const fallbackPrompt = `${input.subject}${input.context ? ` — ${input.context.slice(0, 220)}` : ''}. ${purposeDirective}. ${styleDirective}. ${cultureDirective}.${dnaBlock} Strictly no embedded text, no letters, no watermark.`;

  try {
    const refined = await callGroqChatWithFailover({
      preferredModel: 'llama-3.1-8b-instant',
      temperature: 0.5,
      maxTokens: 180,
      timeoutMs: 8000,
      messages: [
        {
          role: 'system',
          content:
            'You are a world-class commercial art director. Convert the user topic (often in Portuguese) into ONE concise, vivid English image-generation prompt (max 75 words). Describe concrete visual objects, environment, lighting, composition, and mood. Strictly respect the Culture and Brand DNA guidelines. NEVER include text, letters, logos, or watermarks in the image. Output ONLY the prompt text.',
        },
        {
          role: 'user',
          content: `Subject: ${input.subject}\nContext: ${(input.context || '').slice(0, 400)}\nPurpose: ${purposeDirective}\nStyle: ${styleDirective}\nCulture: ${cultureDirective}${dnaBlock}`,
        },
      ],
    });
    const text = refined?.content?.trim().replace(/^["']|["']$/g, '');
    if (text && text.length >= 20) {
      return `${text}. No text, no letters, no watermarks.`;
    }
  } catch {
    // Silent fallback to deterministic prompt
  }

  return fallbackPrompt;
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string; extension: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  if (!match || !match[1] || !match[2]) return null;
  const mimeType = match[1].toLowerCase();
  const base64Data = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length < 256) return null;
  const extension = mimeType.includes('jpeg') || mimeType.includes('jpg')
    ? 'jpg'
    : mimeType.includes('webp')
      ? 'webp'
      : 'png';
  return { buffer, mimeType, extension };
}

async function fetchRemoteImageAsBuffer(
  url: string
): Promise<{ buffer: Buffer; mimeType: string; extension: string } | null> {
  try {
    const res = await fetchWithTimeout(url, { method: 'GET' }, 15_000);
    if (!res.ok) return null;
    const contentType = ((res.headers.get('content-type') || 'image/png').split(';')[0] ?? 'image/png')
      .trim()
      .toLowerCase();
    if (!contentType.startsWith('image/')) return null;
    const ab = await res.arrayBuffer();
    const buffer = Buffer.from(ab);
    if (buffer.length < 256) return null;
    const extension = contentType.includes('jpeg') || contentType.includes('jpg')
      ? 'jpg'
      : contentType.includes('webp')
        ? 'webp'
        : 'png';
    return { buffer, mimeType: contentType, extension };
  } catch {
    return null;
  }
}

async function tryOpenRouterImage(
  prompt: string,
  aspectRatio: AiImageAspectRatio
): Promise<GeneratedImageResult | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;

  const preferred = process.env.OPENROUTER_IMAGE_MODEL?.trim();
  const models = Array.from(
    new Set(
      [
        preferred,
        'google/gemini-2.5-flash-image-preview',
        'google/gemini-2.5-flash-image',
        'black-forest-labs/flux.2-klein-4b',
        'openai/gpt-image-1-mini',
      ].filter((m): m is string => Boolean(m))
    )
  );

  for (const model of models) {
    try {
      const res = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app',
          'X-Title': 'HOT-M AI Image Studio',
        },
        body: JSON.stringify({
          model,
          modalities: ['image', 'text'],
          image_config: { aspect_ratio: aspectRatio },
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!res.ok) continue;

      const data = (await res.json()) as {
        choices?: Array<{
          message?: {
            images?: Array<{ image_url?: { url?: string }; url?: string }>;
            content?:
              | string
              | Array<{
                  type?: string;
                  image_url?: { url?: string };
                  url?: string;
                }>;
          };
        }>;
      };

      const msg = data.choices?.[0]?.message;
      let rawUrl: string | null = null;

      if (Array.isArray(msg?.images) && msg.images.length > 0) {
        rawUrl = msg.images[0]?.image_url?.url || msg.images[0]?.url || null;
      }

      if (!rawUrl && Array.isArray(msg?.content)) {
        for (const part of msg.content) {
          const candidate = part?.image_url?.url || part?.url;
          if (candidate) {
            rawUrl = candidate;
            break;
          }
        }
      }

      if (!rawUrl && typeof msg?.content === 'string') {
        const dataMatch = msg.content.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/);
        if (dataMatch?.[0]) rawUrl = dataMatch[0];
      }

      if (!rawUrl) continue;

      const decoded = rawUrl.startsWith('data:image/')
        ? decodeDataUrl(rawUrl)
        : rawUrl.startsWith('http')
          ? await fetchRemoteImageAsBuffer(rawUrl)
          : null;

      if (decoded) {
        return {
          ...decoded,
          providerUsed: 'OPENROUTER',
          modelUsed: model,
          refinedPrompt: prompt,
        };
      }
    } catch {
      continue;
    }
  }

  return null;
}

async function tryGeminiNativeImage(
  prompt: string,
  aspectRatio: AiImageAspectRatio
): Promise<GeneratedImageResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const geminiModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];

  for (const model of geminiModels) {
    try {
      const res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${prompt} Aspect ratio ${aspectRatio}.` }] }],
            generationConfig: {
              responseModalities: ['IMAGE', 'TEXT'],
            },
          }),
        }
      );

      if (!res.ok) continue;

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      };

      const parts = data.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        const inline = part.inlineData || (part.inline_data ? { mimeType: part.inline_data.mime_type, data: part.inline_data.data } : null);
        if (inline?.data) {
          const mimeType = (inline.mimeType || 'image/png').toLowerCase();
          const buffer = Buffer.from(inline.data, 'base64');
          if (buffer.length >= 256) {
            const extension = mimeType.includes('jpeg') || mimeType.includes('jpg')
              ? 'jpg'
              : mimeType.includes('webp')
                ? 'webp'
                : 'png';
            return {
              buffer,
              mimeType,
              extension,
              providerUsed: 'GEMINI',
              modelUsed: model,
              refinedPrompt: prompt,
            };
          }
        }
      }
    } catch {
      continue;
    }
  }

  return null;
}

async function tryOpenAiNativeImage(
  prompt: string,
  aspectRatio: AiImageAspectRatio
): Promise<GeneratedImageResult | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const size =
    aspectRatio === '16:9'
      ? '1536x1024'
      : aspectRatio === '3:4' || aspectRatio === '4:5'
        ? '1024x1536'
        : '1024x1024';

  try {
    const res = await fetchWithTimeout('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-image-1-mini',
        prompt,
        size,
      }),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };

    const item = data.data?.[0];
    if (item?.b64_json) {
      const buffer = Buffer.from(item.b64_json, 'base64');
      if (buffer.length >= 256) {
        return {
          buffer,
          mimeType: 'image/png',
          extension: 'png',
          providerUsed: 'OPENAI',
          modelUsed: 'gpt-image-1-mini',
          refinedPrompt: prompt,
        };
      }
    }
    if (item?.url) {
      const downloaded = await fetchRemoteImageAsBuffer(item.url);
      if (downloaded) {
        return {
          ...downloaded,
          providerUsed: 'OPENAI',
          modelUsed: 'gpt-image-1-mini',
          refinedPrompt: prompt,
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function generateRealisticImageWithFailover(
  input: GenerateRealisticImageInput
): Promise<GeneratedImageResult | null> {
  const aspectRatio = input.aspectRatio ?? (input.purpose === 'EBOOK_COVER' ? '3:4' : '16:9');
  const refinedPrompt = await refineVisualPrompt({ ...input, aspectRatio });

  const openRouterRes = await tryOpenRouterImage(refinedPrompt, aspectRatio);
  if (openRouterRes) return openRouterRes;

  const geminiRes = await tryGeminiNativeImage(refinedPrompt, aspectRatio);
  if (geminiRes) return geminiRes;

  const openAiRes = await tryOpenAiNativeImage(refinedPrompt, aspectRatio);
  if (openAiRes) return openAiRes;

  return null;
}
