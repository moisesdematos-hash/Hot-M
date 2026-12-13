import {
  getTopicPhotoAlternatives,
  resolveRealisticEbookImage,
} from '@/modules/ai-studio/ebook-visuals';
import { nextEditorialId } from './adapter';
import type {
  EditorialBlock,
  EditorialDocumentV2,
  EditorialSection,
  EditorialThemeId,
} from './types';

export interface EditorialIdeationResult {
  titles: Array<{ title: string; subtitle: string; angle: string }>;
  refinedObjective: string;
  refinedAudience: string;
  recommendedThemeId: EditorialThemeId;
  recommendedThemeReason: string;
  suggestedChapters: Array<{
    title: string;
    focus: string;
    recommendedVisual: 'image' | 'diagram' | 'table' | 'chart' | 'case_study';
  }>;
  generatedBy: 'AI' | 'HEURISTIC';
}

export interface VisualCompositionReport {
  deduplicatedImages: number;
  diagramsAdded: number;
  calloutsAdded: number;
  tablesOrChartsAdded: number;
  caseStudiesOrExercisesAdded: number;
}

/**
 * Recommends the most fitting Editorial Theme from the 10 premium styles
 * based on semantic analysis of the topic and tone.
 */
export function recommendEditorialTheme(topic: string, tone = ''): {
  themeId: EditorialThemeId;
  reason: string;
} {
  const text = `${topic} ${tone}`.toLowerCase();

  if (/luxo|gastronomia|vinho|moda|joia|arquitetura|alto padrão|hotelaria/.test(text)) {
    return {
      themeId: 'LUXURY',
      reason: 'Estética sofisticada em marfim e dourado ideal para alto padrão e gastronomia autoral.',
    };
  }
  if (/receita|culinária|cozinha|viagem|fotografia|revista|cultura|estilo/.test(text)) {
    return {
      themeId: 'MAGAZINE',
      reason: 'Layout estilo revista internacional que valoriza fotografias editoriais e leitura dinâmica.',
    };
  }
  if (/tese|universidade|bolsa|académic|pesquisa|direito|ciência|medicina|monografia/.test(text)) {
    return {
      themeId: 'ACADEMIC',
      reason: 'Tipografia serifada clássica e rigor estrutural pensados para estudo e pesquisa.',
    };
  }
  if (/vendas|marketing|tráfego|funil|afiliado|copy|anúncio|instagram|tiktok|whatsapp/.test(text)) {
    return {
      themeId: 'DIGITAL_MARKETING',
      reason: 'Alto contraste, leitura escaneável e forte hierarquia para playbooks de conversão.',
    };
  }
  if (/finança|empresa|gestão|b2b|liderança|contabilidade|negócio|estratégia|kwanza|investimento/.test(text)) {
    return {
      themeId: 'CORPORATE',
      reason: 'Visual executivo de consultoria que destaca tabelas, indicadores e decisões estratégicas.',
    };
  }
  if (/curso|apostila|aula|workshop|tutorial|passo a passo|guia prático|iniciante/.test(text)) {
    return {
      themeId: 'EDUCATIONAL',
      reason: 'Estrutura pedagógica acolhedora desenhada para exercícios, resumos e alta retenção.',
    };
  }
  if (/design|criativ|branding|arte|vídeo|youtube|conteúdo/.test(text)) {
    return {
      themeId: 'CREATIVE',
      reason: 'Identidade expressiva e moderna ideal para marcas autorais e criadores.',
    };
  }
  if (/biografia|romance|história|memória|filosofia|espiritual|literatura/.test(text)) {
    return {
      themeId: 'TRADITIONAL_BOOK',
      reason: 'Composição literária clássica confortável para leitura longa e imersiva.',
    };
  }
  if (/minimal|produtividade|foco|hábito|ensaio|manifesto/.test(text)) {
    return {
      themeId: 'MINIMALIST_PREMIUM',
      reason: 'Máximo respiro visual e clareza tipográfica sem distrações.',
    };
  }
  return {
    themeId: 'MODERN_EDITORIAL',
    reason: 'Equilíbrio versátil entre serifa editorial nos títulos e sans-serif limpa no corpo.',
  };
}

/**
 * Extracts meaningful process/step nodes from a section's actual headings or list items
 * so diagrams are grounded in real chapter content rather than generic placeholders.
 */
function extractContextualDiagramNodes(
  section: EditorialSection
): Array<{ label: string; detail?: string }> {
  const headings = section.blocks
    .filter((b): b is Extract<EditorialBlock, { type: 'heading' }> => b.type === 'heading')
    .map((h) => h.text.trim())
    .filter(Boolean);

  if (headings.length >= 3) {
    return headings.slice(0, 4).map((h, i) => ({
      label: `${i + 1}. ${h.slice(0, 20)}`,
      detail: h.length > 20 ? h.slice(20, 46).trim() : 'Etapa chave',
    }));
  }

  const firstList = section.blocks.find(
    (b): b is Extract<EditorialBlock, { type: 'list' }> => b.type === 'list' && b.items.length >= 3
  );
  if (firstList) {
    return firstList.items.slice(0, 4).map((item, i) => ({
      label: `Passo ${i + 1}`,
      detail: item.slice(0, 28),
    }));
  }

  if (section.keyTakeaways.length >= 3) {
    return section.keyTakeaways.slice(0, 4).map((t, i) => ({
      label: `Pilar ${i + 1}`,
      detail: t.slice(0, 28),
    }));
  }

  return [];
}

/**
 * Intelligent Editorial Visual Composition Engine (Phase 4):
 * - Guarantees zero duplicate images across cover and all chapters
 * - Evaluates each chapter's actual text and adds ONLY purposeful visual elements
 *   (e.g., process diagram when chapter has sequential steps/headings, exercise/case study when appropriate)
 * - Avoids decorative clutter or forced duplicate charts
 */
export function composeEditorialVisualsForDocument(doc: EditorialDocumentV2): {
  document: EditorialDocumentV2;
  report: VisualCompositionReport;
} {
  const usedImages = new Set<string>();
  if (doc.cover.imageUrl) usedImages.add(doc.cover.imageUrl);

  const report: VisualCompositionReport = {
    deduplicatedImages: 0,
    diagramsAdded: 0,
    calloutsAdded: 0,
    tablesOrChartsAdded: 0,
    caseStudiesOrExercisesAdded: 0,
  };

  const nextSections = doc.sections.map((sec, sIdx) => {
    if (!sec.enabled || sec.type !== 'CHAPTER') return sec;

    let blocks = [...sec.blocks];

    // 1. Deduplicate and semantically match chapter images
    blocks = blocks.map((block) => {
      if (block.type !== 'image') return block;
      if (!usedImages.has(block.url)) {
        usedImages.add(block.url);
        return block;
      }
      const candidates = getTopicPhotoAlternatives(`${sec.title} ${block.keywords || ''} ${doc.title}`);
      const uniqueUrl =
        candidates.find((u) => !usedImages.has(u)) ||
        resolveRealisticEbookImage(`${doc.title} ${sec.title} ${sIdx + 1}`, (sec.number || sIdx + 1) + 7);
      usedImages.add(uniqueUrl);
      report.deduplicatedImages += 1;
      return { ...block, url: uniqueUrl };
    });

    // If chapter has no image yet, add one semantically matched unique editorial photo
    if (!blocks.some((b) => b.type === 'image')) {
      const candidates = getTopicPhotoAlternatives(`${sec.title} ${doc.title}`);
      const uniqueUrl =
        candidates.find((u) => !usedImages.has(u)) ||
        resolveRealisticEbookImage(`${doc.title} ${sec.title}`, sec.number || sIdx + 1);
      usedImages.add(uniqueUrl);
      blocks.unshift({
        id: nextEditorialId('img'),
        type: 'image',
        url: uniqueUrl,
        caption: `Figura ${sec.number || sIdx + 1}.1 — ${sec.title}`,
        alt: sec.title,
        layout: 'centered',
      });
    }

    // 2. Add a grounded Process Diagram only if chapter has >= 3 real steps/headings and no diagram yet
    const hasDiagram = blocks.some((b) => b.type === 'diagram');
    if (!hasDiagram) {
      const nodes = extractContextualDiagramNodes(sec);
      if (nodes.length >= 3) {
        blocks.push({
          id: nextEditorialId('dgm'),
          type: 'diagram',
          diagramType: sIdx % 2 === 0 ? 'process' : 'timeline',
          title: `Mapa Visual — ${sec.title.slice(0, 44)}`,
          nodes,
        });
        report.diagramsAdded += 1;
      }
    }

    // 3. Ensure at least one editorial takeaway callout if none exists and chapter has takeaways
    if (!blocks.some((b) => b.type === 'callout') && sec.keyTakeaways.length > 0) {
      blocks.push({
        id: nextEditorialId('cal'),
        type: 'callout',
        tone: 'insight',
        title: 'Síntese Estratégica do Capítulo',
        text: sec.keyTakeaways.slice(0, 2).join(' • '),
      });
      report.calloutsAdded += 1;
    }

    // 4. Add a practical Exercise block on even chapters if none exists
    if (
      (sec.number || sIdx + 1) % 2 === 0 &&
      !blocks.some((b) => b.type === 'exercise' || b.type === 'case_study')
    ) {
      blocks.push({
        id: nextEditorialId('ex'),
        type: 'exercise',
        title: `Aplicação Prática — ${sec.title.slice(0, 38)}`,
        prompt: `Coloque em prática os conceitos de "${sec.title}" seguindo este roteiro rápido:`,
        steps:
          sec.keyTakeaways.length > 0
            ? sec.keyTakeaways.slice(0, 3)
            : [
                'Reveja o ponto principal deste capítulo',
                'Aplique a técnica no seu projeto atual',
                'Registe o resultado obtido para o próximo capítulo',
              ],
      });
      report.caseStudiesOrExercisesAdded += 1;
    }

    return { ...sec, blocks };
  });

  return {
    document: {
      ...doc,
      sections: nextSections,
      updatedAt: new Date().toISOString(),
    },
    report,
  };
}
