import { describe, it, expect } from 'vitest';
import {
  buildFallbackChapterChart,
  renderChartSvgString,
  renderPublishedEbookHtml,
  resolveRealisticEbookImage,
} from '@/modules/ai-studio/ebook-visuals';

describe('E-book Visuals Engine (Realistic Photos & SVG Charts)', () => {
  it('resolves distinct realistic HTTPS photos matched to domain topics', () => {
    const food1 = resolveRealisticEbookImage('Receitas Tradicionais de Angola', 1);
    const food2 = resolveRealisticEbookImage('Receitas Tradicionais de Angola', 2);
    const finance1 = resolveRealisticEbookImage('Finanças e Investimentos no Multicaixa', 1);

    expect(food1).toMatch(/^https:\/\/images\.unsplash\.com\//);
    expect(food2).toMatch(/^https:\/\/images\.unsplash\.com\//);
    expect(food1).not.toBe(food2);
    expect(food1).not.toBe(finance1);
  });

  it('assigns distinct dish-matched photos for burgers, BBQ, seafood, stews, pasta, and desserts', () => {
    const dishes = [
      resolveRealisticEbookImage('Receitas dos EUA', 1, 'Cheeseburger artesanal'),
      resolveRealisticEbookImage('Receitas dos EUA', 2, 'Costela BBQ churrasco'),
      resolveRealisticEbookImage('Receitas de Portugal', 3, 'Bacalhau assado peixe'),
      resolveRealisticEbookImage('Receitas da Rússia', 4, 'Sopa Borscht tradicional'),
      resolveRealisticEbookImage('Receitas da China', 5, 'Noodles wok dim sum'),
      resolveRealisticEbookImage('Receitas dos EUA', 6, 'Tarte de maçã sobremesa bolo'),
    ];
    expect(new Set(dishes).size).toBe(6);
  });

  it('attaches analytical charts selectively across chapters', () => {
    const ch1 = buildFallbackChapterChart('Tráfego Pago & Vendas', 'Funil de Vendas', 1);
    const ch2 = buildFallbackChapterChart('Tráfego Pago & Vendas', 'Escala de Anúncios', 2);
    const ch3 = buildFallbackChapterChart('Tráfego Pago & Vendas', 'Copywriting', 3);

    expect(ch1).not.toBeNull();
    expect(ch1?.data.length).toBeGreaterThanOrEqual(3);
    expect(ch2).not.toBeNull();
    // Odd chapters > 2 intentionally omit fallback chart so charts appear selectively ("por vezes gráficos")
    expect(ch3).toBeNull();
  });

  it('renders valid SVG markup for bar, line, and donut charts', () => {
    const baseData = [
      { label: 'Canal A', value: 45 },
      { label: 'Canal B', value: 35 },
      { label: 'Canal C', value: 20 },
    ];

    for (const type of ['bar', 'line', 'donut'] as const) {
      const svg = renderChartSvgString({
        title: `Gráfico ${type}`,
        type,
        unit: '%',
        data: baseData,
      });
      expect(svg).toContain('<svg');
      expect(svg).toContain('</svg>');
      expect(svg).toContain('Canal A');
    }
  });

  it('embeds cover photo, chapter photos, captions, and SVG charts in exported HTML/PDF', () => {
    const html = renderPublishedEbookHtml({
      title: 'Gastronomia de Angola',
      subtitle: 'Receitas Autênticas',
      authorName: 'Chef Moisés',
      coverTheme: 'ORANGE',
      introduction: 'Introdução ao livro.',
      chapters: [
        {
          number: 1,
          title: 'Muamba de Galinha',
          content: '## Ingredientes\n\nTexto da receita.\n\n> 💡 DICA DE OURO: Use óleo de palma fresco.',
          keyTakeaways: ['Temperar bem a galinha'],
        },
      ],
      quiz: [],
      glossary: [],
    });

    expect(html).toContain('background-image:');
    expect(html).toContain('<figure class="chapter-photo">');
    expect(html).toContain('<img src="https://images.unsplash.com/');
    expect(html).toContain('<figure class="chart-box">');
    expect(html).toContain('<svg');
  });

  it('renders bold, italic, bullet ingredients, numbered steps, and eager PDF images cleanly', () => {
    const html = renderPublishedEbookHtml({
      title: 'Receitas Clássicas',
      subtitle: 'Livro Completo',
      authorName: 'Chef Moisés',
      coverTheme: 'ORANGE',
      introduction: 'Introdução.',
      chapters: [
        {
          number: 1,
          title: 'Hambúrguer Artesanal',
          content: [
            '## Ingredientes',
            '- **500g de carne bovina** moída',
            '- *1 colher* de sal fino',
            '### Modo de Preparo',
            '1. **Aqueça a chapa** em lume alto.',
            '2. Grelhe por 3 minutos de cada lado.',
          ].join('\n'),
          keyTakeaways: ['Não esmagar a carne'],
        },
      ],
      quiz: [],
      glossary: [],
    });

    expect(html).toContain('<strong>500g de carne bovina</strong>');
    expect(html).toContain('<em>1 colher</em>');
    expect(html).toContain('<ul ');
    expect(html).toContain('<ol ');
    expect(html).toContain('loading="eager"');
    expect(html).not.toContain('**500g');
  });
});
