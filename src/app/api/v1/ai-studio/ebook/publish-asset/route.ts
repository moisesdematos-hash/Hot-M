import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import type { GeneratedEbook } from '@/modules/ai-studio/whiteboard-service';

const publishAssetSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  ebook: z.object({
    title: z.string().min(2),
    subtitle: z.string().optional().default(''),
    authorName: z.string().optional().default('HOT-M Academy'),
    coverTheme: z.enum(['ORANGE', 'INDIGO', 'EMERALD', 'SLATE']).optional().default('ORANGE'),
    introduction: z.string().optional().default(''),
    chapters: z
      .array(
        z.object({
          number: z.number(),
          title: z.string(),
          content: z.string(),
          keyTakeaways: z.array(z.string()).default([]),
        })
      )
      .min(1),
    quiz: z
      .array(
        z.object({
          question: z.string(),
          options: z.array(z.string()),
          correctIndex: z.number(),
        })
      )
      .default([]),
    glossary: z
      .array(
        z.object({
          term: z.string(),
          definition: z.string(),
        })
      )
      .default([]),
  }),
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBookHtml(ebook: Pick<GeneratedEbook, 'title' | 'subtitle' | 'authorName' | 'coverTheme' | 'introduction' | 'chapters' | 'quiz' | 'glossary'>): string {
  const coverColors: Record<string, string> = {
    ORANGE: 'linear-gradient(135deg, #ea580c, #d97706, #0f172a)',
    INDIGO: 'linear-gradient(135deg, #4338ca, #7e22ce, #0f172a)',
    EMERALD: 'linear-gradient(135deg, #047857, #0f766e, #0f172a)',
    SLATE: 'linear-gradient(135deg, #1e293b, #0f172a, #020617)',
  };

  const renderChapterBody = (content: string) =>
    content
      .split('\n')
      .map((raw) => {
        const line = raw.trim();
        if (!line) return '';
        if (line.startsWith('## ')) return `<h3>${escapeHtml(line.slice(3))}</h3>`;
        if (line.startsWith('### ')) return `<h4>${escapeHtml(line.slice(4))}</h4>`;
        if (line.startsWith('>')) {
          return `<div class="callout">${escapeHtml(line.replace(/^>\s*/, ''))}</div>`;
        }
        return `<p>${escapeHtml(line)}</p>`;
      })
      .join('\n');

  const chaptersHtml = ebook.chapters
    .map(
      (ch) => `
      <section class="chapter" id="cap-${ch.number}">
        <span class="badge">CAPÍTULO ${ch.number}</span>
        <h2>${escapeHtml(ch.title)}</h2>
        ${renderChapterBody(ch.content)}
        ${
          ch.keyTakeaways.length > 0
            ? `<div class="takeaways"><strong>Resumo Executivo:</strong><ul>${ch.keyTakeaways
                .map((k) => `<li>${escapeHtml(k)}</li>`)
                .join('')}</ul></div>`
            : ''
        }
      </section>`
    )
    .join('\n');

  const quizHtml =
    ebook.quiz.length > 0
      ? `<section class="chapter"><h2>📝 Questionário de Avaliação &amp; Gabarito</h2>${ebook.quiz
          .map(
            (q, i) =>
              `<div class="quiz-box"><p><strong>${i + 1}. ${escapeHtml(q.question)}</strong></p><ul>${q.options
                .map(
                  (o, oi) =>
                    `<li class="${oi === q.correctIndex ? 'correct' : ''}">${String.fromCharCode(65 + oi)}) ${escapeHtml(o)}${
                      oi === q.correctIndex ? ' ✓' : ''
                    }</li>`
                )
                .join('')}</ul></div>`
          )
          .join('')}</section>`
      : '';

  const glossaryHtml =
    ebook.glossary.length > 0
      ? `<section class="chapter"><h2>📖 Glossário Essencial</h2><div class="glossary">${ebook.glossary
          .map((g) => `<div class="g-item"><strong>${escapeHtml(g.term)}</strong><p>${escapeHtml(g.definition)}</p></div>`)
          .join('')}</div></section>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(ebook.title)} — HOT-M Editorial</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; line-height: 1.7; }
    .toolbar { position: sticky; top: 0; background: #0f172a; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; }
    .toolbar button { background: #ea580c; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; }
    .book { max-width: 820px; margin: 24px auto; background: #fff; box-shadow: 0 20px 50px rgba(0,0,0,0.08); border-radius: 16px; overflow: hidden; }
    .cover { background: ${coverColors[ebook.coverTheme || 'ORANGE']}; color: #fff; padding: 64px 48px; min-height: 460px; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
    .cover h1 { font-size: 38px; line-height: 1.15; margin: 16px 0; }
    .toc, .chapter { padding: 48px; border-top: 1px solid #e2e8f0; }
    .chapter { page-break-before: always; }
    .badge { font-size: 11px; font-weight: 800; color: #ea580c; letter-spacing: 1px; }
    h2 { font-size: 26px; margin: 6px 0 20px; }
    h3 { font-size: 18px; margin-top: 24px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .callout { background: #fffbeb; border-left: 4px solid #f59e0b; padding: 14px 16px; margin: 16px 0; border-radius: 0 8px 8px 0; font-weight: 500; }
    .takeaways, .quiz-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-top: 20px; }
    .correct { color: #047857; font-weight: 700; }
    .glossary { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .g-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    @media print { .toolbar { display: none; } .book { box-shadow: none; margin: 0; max-width: 100%; border-radius: 0; } body { background: #fff; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>📘 ${escapeHtml(ebook.title)} — Edição Oficial HOT-M</span>
    <button onclick="window.print()">🖨️ Baixar / Imprimir PDF</button>
  </div>
  <article class="book">
    <header class="cover">
      <div><strong>HOT-M EDITORIAL EDITION</strong></div>
      <div>
        <h1>${escapeHtml(ebook.title)}</h1>
        <p>${escapeHtml(ebook.subtitle || '')}</p>
      </div>
      <div>Autor: <strong>${escapeHtml(ebook.authorName || 'HOT-M Academy')}</strong></div>
    </header>
    <section class="toc">
      <h2>📑 Sumário</h2>
      <p>${escapeHtml(ebook.introduction || '')}</p>
      <ol>${ebook.chapters.map((c) => `<li><a href="#cap-${c.number}">${escapeHtml(c.title)}</a></li>`).join('')}</ol>
    </section>
    ${chaptersHtml}
    ${quizHtml}
    ${glossaryHtml}
  </article>
</body>
</html>`;
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = publishAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados inválidos para publicar E-book no produto', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { productId, ebook } = parsed.data;

    // Verify ownership
    const { data: product, error: prodErr } = await supabase
      .from('products')
      .select('id, creator_id, slug, title')
      .eq('id', productId)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 });
    }
    if (product.creator_id !== session.id) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Apenas o produtor dono deste produto pode publicar a entrega.' },
        { status: 403 }
      );
    }

    const htmlDoc = renderBookHtml(ebook);
    const buffer = Buffer.from(htmlDoc, 'utf-8');
    const safeSlug = (product.slug || 'ebook').replace(/[^a-zA-Z0-9_-]/g, '_');
    const assetPath = `ebooks/${productId}/${safeSlug}_${Date.now()}.html`;

    const adminClient = createAdminSupabaseClient();
    await adminClient.storage
      .createBucket('digital_assets', { public: false })
      .catch(() => {});

    const { error: uploadError } = await adminClient.storage
      .from('digital_assets')
      .upload(assetPath, buffer, {
        contentType: 'text/html; charset=utf-8',
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Falha ao enviar E-book para o bucket privado: ${uploadError.message}` },
        { status: 400 }
      );
    }

    const { error: updateError } = await adminClient
      .from('products')
      .update({
        asset_file_url: assetPath,
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId);

    if (updateError) {
      return NextResponse.json(
        { error: `E-book enviado, mas falhou ao vincular ao produto: ${updateError.message}` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      assetPath,
      productSlug: product.slug,
      message: 'E-book publicado no bucket privado e vinculado à entrega automática do produto!',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar E-book no produto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
