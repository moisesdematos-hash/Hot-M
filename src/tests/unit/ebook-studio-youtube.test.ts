import { describe, expect, it } from 'vitest';
import {
  buildConversionDocumentFromTranscript,
  buildOriginalDocumentFromApprovedBlueprint,
  extractYouTubeVideoId,
  parseManualTranscriptText,
} from '@/modules/ebook-studio/youtube-service';
import { EditorialDocumentV2Schema } from '@/modules/ebook-studio/types';
import { exportEditorialToPdf } from '@/modules/ebook-studio/pdf-exporter';

describe('YouTube to eBook AI — Section 16.11 Two-Mode System', () => {
  it('extracts 11-character YouTube video IDs from all standard URL formats', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/live/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://example.com/not-youtube')).toBeNull();
  });

  it('Mode 1 (Original Inspiration): builds a 100% original EditorialDocumentV2 from approved concept and outline', async () => {
    const doc = buildOriginalDocumentFromApprovedBlueprint({
      title: 'Arquitetura Prática de Finanças Pessoais',
      subtitle: 'Um método independente para organizar orçamento e investir em Angola',
      authorName: 'Moisés Figueiredo',
      objective: 'Ensinar gestão financeira prática passo a passo.',
      targetAudience: 'Jovens profissionais e famílias',
      centralTheme: 'Finanças Pessoais',
      uniqueAngle: 'Abordagem prática com checklists semanais em Kwanza.',
      themeId: 'CORPORATE',
      language: 'pt-AO',
      outline: [
        { id: 'c1', title: 'Diagnóstico do Orçamento', focus: 'Mapear entradas e saídas', pedagogicalGoal: 'Criar mapa mensal' },
        { id: 'c2', title: 'Reserva de Segurança', focus: 'Proteger liquidez', pedagogicalGoal: 'Definir meta de 6 meses' },
        { id: 'c3', title: 'Plano de Investimentos', focus: 'Diversificação consciente', pedagogicalGoal: 'Montar carteira inicial' },
      ],
    });

    expect(EditorialDocumentV2Schema.safeParse(doc).success).toBe(true);
    expect(doc.creationMode).toBe('YOUTUBE');
    expect(doc.sections.filter((s) => s.type === 'CHAPTER')).toHaveLength(3);

    const pdf = await exportEditorialToPdf(doc, { embedRemoteImages: false });
    expect(pdf.pageCount).toBeGreaterThanOrEqual(8);
  });

  it('Mode 2 (Authorized Content Conversion): preserves timestamps, source links and distinguishes editorial additions', () => {
    const segments = parseManualTranscriptText(
      [
        '00:00 Bem-vindos à aula sobre criação de infoprodutos em Angola.',
        '01:45 O primeiro passo é validar a dor real do cliente no WhatsApp.',
        '04:10 No segundo passo estruturamos a oferta com Multicaixa Express.',
        '07:30 Por fim ativamos afiliados para multiplicar as vendas.',
      ].join('\n')
    );

    expect(segments).toHaveLength(4);
    expect(segments[1]!.timestamp).toBe('01:45');

    const doc = buildConversionDocumentFromTranscript({
      meta: {
        videoId: 'dQw4w9WgXcQ',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title: 'Aula Completa de Infoprodutos',
        channelName: 'HOT-M Academy',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      },
      segments,
      authorName: 'HOT-M Academy',
      chaptersCount: 2,
    });

    expect(EditorialDocumentV2Schema.safeParse(doc).success).toBe(true);
    const chapters = doc.sections.filter((s) => s.type === 'CHAPTER');
    expect(chapters).toHaveLength(2);
    expect(chapters[0]!.title).toContain('[00:00]');

    // Verify clear distinction between original source content and editorial additions
    const serialized = JSON.stringify(chapters[0]!.blocks);
    expect(serialized).toContain('Conteúdo da Fonte Original');
    expect(serialized).toContain('Complemento Editorial');

    // Verify source reference link in REFERENCES section
    const refs = doc.sections.find((s) => s.type === 'REFERENCES');
    expect(refs).toBeTruthy();
    expect(JSON.stringify(refs!.blocks)).toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });
});
