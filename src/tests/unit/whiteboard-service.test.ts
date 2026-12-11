import { describe, it, expect } from 'vitest';
import {
  WhiteboardService,
  generateWhiteboardSchema,
} from '@/modules/ai-studio/whiteboard-service';
import { createProjectSchema } from '@/modules/ai-studio/whiteboard-project-service';

describe('Whiteboard Studio Pro Unit Tests (Phase 25)', () => {
  it('generates 4 structured whiteboard scenes with cartoon character and style', async () => {
    const parsed = generateWhiteboardSchema.parse({
      lessonTitle: 'Aula 1.1 — Tráfego Pago com Multicaixa',
      script:
        'Bem-vindo à aula de tráfego pago. Primeiro vamos configurar o Meta Pixel. Em seguida estruturamos campanhas focadas em conversão. Por fim medimos o retorno sobre investimento em Kwanzas.',
      avatarName: 'Dra. Beatriz',
      visualStyle: 'CARTOON_ANIMATION',
      language: 'pt-AO',
      character: 'empresaria',
    });

    const storyboard = await WhiteboardService.generateStoryboard({
      ...parsed,
      groqApiKey: '',
    });

    expect(storyboard.scenes.length).toBe(4);
    expect(storyboard.visualStyle).toBe('CARTOON_ANIMATION');
    expect(storyboard.scenes[0]!.character).toBe('empresaria');
    expect(storyboard.totalDurationSeconds).toBeGreaterThanOrEqual(20);
  });

  it('exports synchronized valid .SRT subtitles from scenes', async () => {
    const storyboard = await WhiteboardService.generateStoryboard({
      lessonTitle: 'Teste SRT',
      script: 'Primeira cena explicativa. Segunda cena prática. Terceira cena de resumo.',
      groqApiKey: '',
    });

    const srt = WhiteboardService.generateSrtSubtitles(storyboard.scenes);
    expect(srt).toContain('00:00:00,000 --> 00:00:07,000');
    expect(srt).toContain('00:00:07,000 --> 00:00:14,000');
  });

  it('generates coherent E-book with chapters, quiz and glossary', async () => {
    const ebook = await WhiteboardService.generateEbookFromContent({
      title: 'Finanças BODIVA',
      topic: 'Investimentos em Títulos do Tesouro em Angola',
      targetAudience: 'Investidores iniciantes',
      groqApiKey: '',
    });

    expect(ebook.chapters.length).toBeGreaterThanOrEqual(2);
    expect(ebook.quiz.length).toBeGreaterThanOrEqual(1);
    expect(ebook.glossary.length).toBeGreaterThanOrEqual(2);
  });

  it('validates whiteboard project creation schema', () => {
    const proj = createProjectSchema.parse({
      title: 'Projeto Aula 1',
      mode: 'WHITEBOARD',
      visualStyle: 'COLORFUL_PREMIUM',
      aspectRatio: '9:16',
      language: 'pt-AO',
      topic: 'Vendas no Multicaixa Express',
    });

    expect(proj.aspectRatio).toBe('9:16');
    expect(proj.visualStyle).toBe('COLORFUL_PREMIUM');
  });

  it('respects configurable ebook chaptersCount and minWordsPerChapter >= 1500', async () => {
    const ebook = await WhiteboardService.generateEbookFromContent({
      title: 'Guia Mestre de Vendas Digitais',
      topic: 'Vendas Online em Angola',
      chaptersCount: 6,
      minWordsPerChapter: 1500,
      outlineOnly: true,
      groqApiKey: '',
    });

    expect(ebook.chapters.length).toBe(6);
    expect(ebook.subtitle).toContain('6 Capítulos');
    expect(ebook.subtitle).toContain('1500');

    const chapter = await WhiteboardService.generateEbookChapter({
      bookTitle: ebook.title,
      topic: 'Vendas Online em Angola',
      chapterNumber: 1,
      totalChapters: 6,
      chapterTitle: ebook.chapters[0]!.title,
      minWordsPerChapter: 1500,
      groqApiKey: '',
    });

    expect(chapter.content.length).toBeGreaterThan(100);
    expect(chapter.wordCount).toBeGreaterThan(20);
  });

  it('supports editorial review agent and 360 marketing sales kit generation', async () => {
    const review = await WhiteboardService.reviewAndPolishChapter({
      bookTitle: 'Guia Mestre',
      chapterTitle: 'Capítulo 1 — Fundamentos',
      content:
        'Este capítulo apresenta as bases práticas de vendas digitais em Angola com Multicaixa Express e WhatsApp Business.',
      marketPreset: 'ANGOLA_AOA',
      groqApiKey: '',
    });

    expect(review.wordCount).toBeGreaterThan(10);
    expect(review.improvementsSummary.length).toBeGreaterThanOrEqual(1);

    const kit = await WhiteboardService.generateMarketing360Kit({
      title: 'Guia Mestre de Vendas',
      topic: 'Tráfego Pago em Angola',
      marketPreset: 'ANGOLA_AOA',
      groqApiKey: '',
    });

    expect(kit.salesPageHeadline.length).toBeGreaterThan(10);
    expect(kit.adScripts.length).toBeGreaterThanOrEqual(2);
    expect(kit.whatsappSequence.length).toBe(3);
    expect(kit.certificationExam.length).toBeGreaterThanOrEqual(1);
  });
});
