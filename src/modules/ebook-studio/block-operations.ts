import { resolveRealisticEbookImage } from '@/modules/ai-studio/ebook-visuals';
import { nextEditorialId } from './adapter';
import type { EditorialBlock, EditorialDocumentV2 } from './types';

export type EditorialBlockType = EditorialBlock['type'];

export function createEditorialBlock(
  type: EditorialBlockType,
  contextTitle = 'Tema Editorial'
): EditorialBlock {
  switch (type) {
    case 'heading':
      return {
        id: nextEditorialId('h'),
        type: 'heading',
        level: 2,
        text: 'Novo Subtítulo da Secção',
      };
    case 'paragraph':
      return {
        id: nextEditorialId('p'),
        type: 'paragraph',
        text: 'Desenvolva aqui a sua ideia principal com clareza, exemplos práticos e linguagem direta para o leitor.',
      };
    case 'quote':
      return {
        id: nextEditorialId('qt'),
        type: 'quote',
        text: 'A clareza editorial transforma conhecimento complexo em resultados práticos.',
        attribution: 'Autor da Obra',
      };
    case 'callout':
      return {
        id: nextEditorialId('cal'),
        type: 'callout',
        tone: 'tip',
        title: 'Dica de Ouro',
        text: 'Destaque aqui um insight essencial, alerta prático ou resumo rápido que o leitor não pode esquecer.',
      };
    case 'list':
      return {
        id: nextEditorialId('lst'),
        type: 'list',
        ordered: false,
        items: ['Primeiro ponto-chave', 'Segundo ponto-chave', 'Terceiro ponto-chave'],
      };
    case 'table':
      return {
        id: nextEditorialId('tbl'),
        type: 'table',
        caption: 'Tabela Comparativa',
        headers: ['Critério', 'Abordagem Comum', 'Abordagem Recomendada'],
        rows: [
          ['Execução', 'Improvisada', 'Estruturada passo a passo'],
          ['Resultado', 'Inconsistente', 'Mensurável e escalável'],
        ],
      };
    case 'image':
      return {
        id: nextEditorialId('img'),
        type: 'image',
        url: resolveRealisticEbookImage(contextTitle, Math.floor(Math.random() * 6) + 1),
        caption: `Figura — Ilustração editorial: ${contextTitle}`,
        alt: contextTitle,
        layout: 'centered',
      };
    case 'chart':
      return {
        id: nextEditorialId('cht'),
        type: 'chart',
        chart: {
          title: `Indicadores-Chave — ${contextTitle.slice(0, 36)}`,
          subtitle: 'Comparativo percentual de impacto',
          type: 'bar',
          unit: '%',
          data: [
            { label: 'Planeamento', value: 35 },
            { label: 'Execução', value: 78 },
            { label: 'Otimização', value: 92 },
          ],
        },
      };
    case 'diagram':
      return {
        id: nextEditorialId('dgm'),
        type: 'diagram',
        diagramType: 'process',
        title: 'Fluxo Estratégico em 4 Etapas',
        nodes: [
          { label: '1. Diagnóstico', detail: 'Mapear cenário atual' },
          { label: '2. Estrutura', detail: 'Definir plano claro' },
          { label: '3. Execução', detail: 'Aplicar com método' },
          { label: '4. Escala', detail: 'Medir e multiplicar' },
        ],
      };
    case 'case_study':
      return {
        id: nextEditorialId('cs'),
        type: 'case_study',
        title: 'Caso Real Aplicado',
        context: 'Descreva o desafio inicial encontrado e as restrições de mercado.',
        outcome: 'Explique os resultados concretos obtidos após aplicar o método deste capítulo.',
      };
    case 'exercise':
      return {
        id: nextEditorialId('ex'),
        type: 'exercise',
        title: 'Exercício Prático de Aplicação',
        prompt: 'Reserve 15 minutos e complete as etapas abaixo usando o seu cenário real:',
        steps: [
          'Identifique o principal gargalo atual',
          'Defina uma meta mensurável para os próximos 7 dias',
          'Registe o primeiro passo executável hoje',
        ],
      };
    case 'divider':
      return {
        id: nextEditorialId('div'),
        type: 'divider',
        style: 'ornament',
      };
    case 'page_break':
      return {
        id: nextEditorialId('pgb'),
        type: 'page_break',
      };
  }
}

export function insertBlockInSection(
  doc: EditorialDocumentV2,
  sectionId: string,
  block: EditorialBlock,
  afterBlockId?: string
): EditorialDocumentV2 {
  return {
    ...doc,
    sections: doc.sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      if (!afterBlockId) {
        return { ...sec, blocks: [...sec.blocks, block] };
      }
      const idx = sec.blocks.findIndex((b) => b.id === afterBlockId);
      if (idx === -1) return { ...sec, blocks: [...sec.blocks, block] };
      const next = [...sec.blocks];
      next.splice(idx + 1, 0, block);
      return { ...sec, blocks: next };
    }),
    updatedAt: new Date().toISOString(),
  };
}

export function updateBlockInSection(
  doc: EditorialDocumentV2,
  sectionId: string,
  blockId: string,
  updater: (block: EditorialBlock) => EditorialBlock
): EditorialDocumentV2 {
  return {
    ...doc,
    sections: doc.sections.map((sec) =>
      sec.id === sectionId
        ? {
            ...sec,
            blocks: sec.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
          }
        : sec
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteBlockInSection(
  doc: EditorialDocumentV2,
  sectionId: string,
  blockId: string
): EditorialDocumentV2 {
  return {
    ...doc,
    sections: doc.sections.map((sec) =>
      sec.id === sectionId
        ? { ...sec, blocks: sec.blocks.filter((b) => b.id !== blockId) }
        : sec
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function duplicateBlockInSection(
  doc: EditorialDocumentV2,
  sectionId: string,
  blockId: string
): EditorialDocumentV2 {
  return {
    ...doc,
    sections: doc.sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      const idx = sec.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return sec;
      const original = sec.blocks[idx]!;
      const clone: EditorialBlock = JSON.parse(JSON.stringify(original));
      clone.id = nextEditorialId(clone.type.slice(0, 3));
      const next = [...sec.blocks];
      next.splice(idx + 1, 0, clone);
      return { ...sec, blocks: next };
    }),
    updatedAt: new Date().toISOString(),
  };
}

export function reorderBlocksInSection(
  doc: EditorialDocumentV2,
  sectionId: string,
  fromIndex: number,
  toIndex: number
): EditorialDocumentV2 {
  return {
    ...doc,
    sections: doc.sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= sec.blocks.length ||
        toIndex >= sec.blocks.length ||
        fromIndex === toIndex
      ) {
        return sec;
      }
      const next = [...sec.blocks];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return sec;
      next.splice(toIndex, 0, moved);
      return { ...sec, blocks: next };
    }),
    updatedAt: new Date().toISOString(),
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Renders an editorial Diagram / Infographic block as a crisp, self-contained vector SVG.
 */
export function renderDiagramSvg(
  block: Extract<EditorialBlock, { type: 'diagram' }>,
  primaryColor = '#1e293b',
  accentColor = '#ea580c'
): string {
  const nodes = block.nodes.slice(0, 6);
  const count = Math.max(1, nodes.length);
  const width = 640;
  const height = block.diagramType === 'timeline' ? 170 : 155;
  const padX = 24;
  const gap = 16;
  const boxW = Math.floor((width - padX * 2 - gap * (count - 1)) / count);
  const boxH = 82;
  const topY = 48;

  const items = nodes
    .map((node, i) => {
      const x = padX + i * (boxW + gap);
      const isLast = i === count - 1;
      const arrow = !isLast
        ? `<path d="M ${x + boxW + 3} ${topY + boxH / 2} L ${x + boxW + gap - 3} ${topY + boxH / 2}" stroke="${accentColor}" stroke-width="2" stroke-linecap="round" /><polygon points="${x + boxW + gap - 2},${topY + boxH / 2} ${x + boxW + gap - 7},${topY + boxH / 2 - 4} ${x + boxW + gap - 7},${topY + boxH / 2 + 4}" fill="${accentColor}" />`
        : '';

      const labelText = escapeXml(node.label.slice(0, 22));
      const detailText = escapeXml((node.detail || '').slice(0, 28));

      return `
        <g>
          <rect x="${x}" y="${topY}" width="${boxW}" height="${boxH}" rx="10" fill="#ffffff" stroke="${primaryColor}" stroke-opacity="0.22" stroke-width="1.5" />
          <rect x="${x}" y="${topY}" width="${boxW}" height="6" rx="3" fill="${i % 2 === 0 ? primaryColor : accentColor}" />
          <text x="${x + boxW / 2}" y="${topY + 34}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a" font-family="system-ui, sans-serif">${labelText}</text>
          <text x="${x + boxW / 2}" y="${topY + 56}" text-anchor="middle" font-size="10" fill="#475569" font-family="system-ui, sans-serif">${detailText}</text>
          ${arrow}
        </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${escapeXml(block.title)}">
    <rect x="0" y="0" width="${width}" height="${height}" rx="14" fill="#f8fafc" />
    <text x="${padX}" y="28" font-size="13" font-weight="800" fill="${primaryColor}" font-family="system-ui, sans-serif">${escapeXml(block.title)}</text>
    ${items}
  </svg>`;
}
