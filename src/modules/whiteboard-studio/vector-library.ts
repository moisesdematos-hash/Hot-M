import {
  StrokePoint,
  VectorAssetDefinition,
  VectorNiche,
  VectorStroke,
  VECTOR_NICHE_META,
  arcPoints,
  circlePoints,
  rectPoints,
} from './vector-packs/primitives';
import { PACK_CULINARIA_SAUDE } from './vector-packs/pack-culinaria-saude';
import { PACK_MARKETING_TECH } from './vector-packs/pack-marketing-tech';
import { PACK_FINANCAS_NEGOCIOS } from './vector-packs/pack-financas-negocios';
import { PACK_EDUCACAO_DIREITO } from './vector-packs/pack-educacao-direito';
import { PACK_AGRO_VIAGENS } from './vector-packs/pack-agro-viagens';
import { PACK_ARTE_BELEZA_FE } from './vector-packs/pack-arte-beleza-fe';

export type { StrokePoint, VectorStroke, VectorAssetDefinition, VectorNiche };
export { VECTOR_NICHE_META };

const CORE_ENGINEERING_AND_CHARACTER_ASSETS: Record<string, VectorAssetDefinition> = {
  // =========================================================================
  // ENGINEERING & POWER DISTRIBUTION (Progressive Technical Illustrations)
  // =========================================================================
  power_tower: {
    key: 'power_tower',
    label: 'Torre de Alta Tensão',
    category: 'engineering',
    niche: 'engenharia',
    keywords: ['torre', 'alta tensao', 'eletricidade', 'energia eletrica', 'transmissao'],
    strokes: [
      { points: [{ x: 0.22, y: 0.96 }, { x: 0.44, y: 0.08 }, { x: 0.56, y: 0.08 }, { x: 0.78, y: 0.96 }], colorRole: 'marker', lineWidthScale: 1.2 },
      { points: [{ x: 0.44, y: 0.08 }, { x: 0.5, y: 0.02 }, { x: 0.56, y: 0.08 }], colorRole: 'marker' },
      { points: [{ x: 0.14, y: 0.24 }, { x: 0.86, y: 0.24 }, { x: 0.72, y: 0.18 }, { x: 0.28, y: 0.18 }, { x: 0.14, y: 0.24 }], colorRole: 'marker', fillRole: 'accent_soft' },
      { points: [{ x: 0.08, y: 0.44 }, { x: 0.92, y: 0.44 }, { x: 0.76, y: 0.37 }, { x: 0.24, y: 0.37 }, { x: 0.08, y: 0.44 }], colorRole: 'marker', fillRole: 'accent_soft' },
      { points: [{ x: 0.36, y: 0.44 }, { x: 0.68, y: 0.68 }, { x: 0.3, y: 0.68 }, { x: 0.64, y: 0.44 }], colorRole: 'marker', lineWidthScale: 0.85 },
      { points: [{ x: 0.3, y: 0.68 }, { x: 0.76, y: 0.94 }, { x: 0.24, y: 0.94 }, { x: 0.7, y: 0.68 }], colorRole: 'marker', lineWidthScale: 0.85 },
      { points: [{ x: 0.16, y: 0.24 }, { x: 0.16, y: 0.31 }], colorRole: 'accent', lineWidthScale: 1.4 },
      { points: [{ x: 0.84, y: 0.24 }, { x: 0.84, y: 0.31 }], colorRole: 'accent', lineWidthScale: 1.4 },
      { points: [{ x: 0.12, y: 0.44 }, { x: 0.12, y: 0.51 }], colorRole: 'accent', lineWidthScale: 1.4 },
      { points: [{ x: 0.88, y: 0.44 }, { x: 0.88, y: 0.51 }], colorRole: 'accent', lineWidthScale: 1.4 },
    ],
  },

  substation: {
    key: 'substation',
    label: 'Subestação Elétrica',
    category: 'engineering',
    niche: 'engenharia',
    keywords: ['subestacao', 'rede eletrica', 'distribuicao', 'energia'],
    strokes: [
      { points: rectPoints(0.06, 0.58, 0.88, 0.36), colorRole: 'marker', fillRole: 'white' },
      { points: rectPoints(0.12, 0.38, 0.34, 0.56), colorRole: 'marker', fillRole: 'accent_soft' },
      { points: rectPoints(0.22, 0.68, 0.14, 0.26), colorRole: 'marker' },
      { points: [{ x: 0.54, y: 0.94 }, { x: 0.54, y: 0.16 }, { x: 0.88, y: 0.16 }, { x: 0.88, y: 0.94 }], colorRole: 'marker', lineWidthScale: 1.15 },
      { points: [{ x: 0.54, y: 0.32 }, { x: 0.88, y: 0.32 }], colorRole: 'accent', lineWidthScale: 1.2 },
      { points: [{ x: 0.64, y: 0.32 }, { x: 0.64, y: 0.58 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.78, y: 0.32 }, { x: 0.78, y: 0.58 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.31, y: 0.43 }, { x: 0.25, y: 0.53 }, { x: 0.31, y: 0.53 }, { x: 0.27, y: 0.63 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  transformer: {
    key: 'transformer',
    label: 'Transformador',
    category: 'engineering',
    niche: 'engenharia',
    keywords: ['transformador', 'tensao', 'bobina', 'eletricidade'],
    strokes: [
      { points: rectPoints(0.2, 0.34, 0.6, 0.58), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: rectPoints(0.1, 0.42, 0.1, 0.42), colorRole: 'marker' },
      { points: rectPoints(0.8, 0.42, 0.1, 0.42), colorRole: 'marker' },
      { points: [{ x: 0.34, y: 0.34 }, { x: 0.34, y: 0.12 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.5, y: 0.34 }, { x: 0.5, y: 0.08 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.66, y: 0.34 }, { x: 0.66, y: 0.12 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: circlePoints(0.43, 0.63, 0.12, 16), colorRole: 'marker', lineWidthScale: 1.0 },
      { points: circlePoints(0.57, 0.63, 0.12, 16), colorRole: 'accent', lineWidthScale: 1.0 },
    ],
  },

  utility_pole: {
    key: 'utility_pole',
    label: 'Poste de Distribuição',
    category: 'engineering',
    niche: 'engenharia',
    keywords: ['poste', 'cabos', 'rede urbana', 'eletricidade'],
    strokes: [
      { points: [{ x: 0.47, y: 0.96 }, { x: 0.48, y: 0.1 }, { x: 0.52, y: 0.1 }, { x: 0.53, y: 0.96 }], colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.15 },
      { points: [{ x: 0.18, y: 0.22 }, { x: 0.82, y: 0.22 }], colorRole: 'marker', lineWidthScale: 1.4 },
      { points: [{ x: 0.32, y: 0.22 }, { x: 0.5, y: 0.36 }, { x: 0.68, y: 0.22 }], colorRole: 'marker', lineWidthScale: 0.9 },
      { points: [{ x: 0.24, y: 0.22 }, { x: 0.24, y: 0.15 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.5, y: 0.22 }, { x: 0.5, y: 0.15 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.76, y: 0.22 }, { x: 0.76, y: 0.15 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: rectPoints(0.54, 0.36, 0.18, 0.24), colorRole: 'marker', fillRole: 'accent_soft' },
    ],
  },

  house: {
    key: 'house',
    label: 'Residência',
    category: 'engineering',
    niche: 'engenharia',
    keywords: ['residencia', 'casa', 'consumo domestico', 'moradia'],
    strokes: [
      { points: [{ x: 0.08, y: 0.46 }, { x: 0.5, y: 0.12 }, { x: 0.92, y: 0.46 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: rectPoints(0.18, 0.46, 0.64, 0.48), colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.15 },
      { points: rectPoints(0.42, 0.64, 0.16, 0.3), colorRole: 'marker', fillRole: 'accent_soft' },
      { points: rectPoints(0.24, 0.56, 0.12, 0.14), colorRole: 'marker' },
      { points: rectPoints(0.64, 0.56, 0.12, 0.14), colorRole: 'marker' },
      { points: [{ x: 0.7, y: 0.28 }, { x: 0.7, y: 0.15 }, { x: 0.78, y: 0.15 }, { x: 0.78, y: 0.35 }], colorRole: 'marker' },
    ],
  },

  building: {
    key: 'building',
    label: 'Edifício Empresarial',
    category: 'engineering',
    niche: 'engenharia',
    keywords: ['edificio', 'predio', 'sede', 'comercial'],
    strokes: [
      { points: rectPoints(0.18, 0.1, 0.64, 0.84), colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.2 },
      { points: rectPoints(0.28, 0.2, 0.14, 0.12), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: rectPoints(0.58, 0.2, 0.14, 0.12), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: rectPoints(0.28, 0.4, 0.14, 0.12), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: rectPoints(0.58, 0.4, 0.14, 0.12), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: rectPoints(0.28, 0.6, 0.14, 0.12), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: rectPoints(0.58, 0.6, 0.14, 0.12), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: rectPoints(0.42, 0.76, 0.16, 0.18), colorRole: 'marker' },
    ],
  },

  // =========================================================================
  // COMPATIBILITY ALIASES (Mantidos para projetos antigos)
  // =========================================================================
  brain: {
    key: 'brain',
    label: 'Cérebro & Aprendizagem',
    category: 'education',
    niche: 'educacao',
    keywords: ['cerebro', 'mente', 'aprendizagem', 'memoria'],
    strokes: [
      { points: arcPoints(0.38, 0.48, 0.24, 0.32, Math.PI * 0.5, Math.PI * 1.5, 18), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: arcPoints(0.62, 0.48, 0.24, 0.32, -Math.PI * 0.5, Math.PI * 0.5, 18), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: [{ x: 0.5, y: 0.18 }, { x: 0.5, y: 0.8 }], colorRole: 'marker' },
      { points: arcPoints(0.36, 0.38, 0.1, 0.08, 0, Math.PI, 10), colorRole: 'accent' },
      { points: arcPoints(0.64, 0.56, 0.1, 0.08, Math.PI, Math.PI * 2, 10), colorRole: 'accent' },
    ],
  },

  money: {
    key: 'money',
    label: 'Moeda Kwanza (Kz)',
    category: 'business',
    niche: 'financas',
    keywords: ['kwanza', 'kz', 'aoa', 'angola', 'dinheiro'],
    strokes: [
      { points: circlePoints(0.5, 0.5, 0.38, 24), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.3 },
      { points: circlePoints(0.5, 0.5, 0.3, 20), colorRole: 'accent', lineWidthScale: 0.9 },
      { points: [{ x: 0.36, y: 0.32 }, { x: 0.36, y: 0.68 }], colorRole: 'marker', lineWidthScale: 1.4 },
      { points: [{ x: 0.54, y: 0.32 }, { x: 0.36, y: 0.5 }, { x: 0.54, y: 0.68 }], colorRole: 'marker', lineWidthScale: 1.4 },
      { points: [{ x: 0.58, y: 0.46 }, { x: 0.7, y: 0.46 }, { x: 0.58, y: 0.66 }, { x: 0.7, y: 0.66 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  target: {
    key: 'target',
    label: 'Alvo / Meta',
    category: 'business',
    niche: 'negocios',
    keywords: ['alvo', 'meta', 'objetivo', 'foco'],
    strokes: [
      { points: circlePoints(0.46, 0.54, 0.36, 22), colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.2 },
      { points: circlePoints(0.46, 0.54, 0.24, 18), colorRole: 'accent', fillRole: 'accent_soft', lineWidthScale: 1.1 },
      { points: circlePoints(0.46, 0.54, 0.1, 14), colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.88, y: 0.12 }, { x: 0.48, y: 0.52 }], colorRole: 'marker', lineWidthScale: 1.3 },
      { points: [{ x: 0.74, y: 0.12 }, { x: 0.88, y: 0.12 }, { x: 0.88, y: 0.26 }], colorRole: 'accent', lineWidthScale: 1.2 },
    ],
  },

  shield: {
    key: 'shield',
    label: 'Escudo & Proteção',
    category: 'business',
    niche: 'direito',
    keywords: ['escudo', 'garantia', 'protecao', 'seguranca'],
    strokes: [
      { points: [{ x: 0.5, y: 0.08 }, { x: 0.84, y: 0.22 }, { x: 0.78, y: 0.62 }, { x: 0.5, y: 0.92 }, { x: 0.22, y: 0.62 }, { x: 0.16, y: 0.22 }, { x: 0.5, y: 0.08 }], colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.25 },
      { points: [{ x: 0.34, y: 0.5 }, { x: 0.46, y: 0.64 }, { x: 0.68, y: 0.36 }], colorRole: 'accent', lineWidthScale: 1.5 },
    ],
  },

  globe: {
    key: 'globe',
    label: 'Mercado Global',
    category: 'business',
    niche: 'negocios',
    keywords: ['global', 'internacional', 'cplp', 'exportacao'],
    strokes: [
      { points: circlePoints(0.5, 0.5, 0.38, 24), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: arcPoints(0.5, 0.5, 0.18, 0.38, 0, Math.PI * 2, 20), colorRole: 'marker', lineWidthScale: 0.9 },
      { points: [{ x: 0.12, y: 0.5 }, { x: 0.88, y: 0.5 }], colorRole: 'accent' },
      { points: [{ x: 0.2, y: 0.32 }, { x: 0.8, y: 0.32 }], colorRole: 'marker', lineWidthScale: 0.85 },
      { points: [{ x: 0.2, y: 0.68 }, { x: 0.8, y: 0.68 }], colorRole: 'marker', lineWidthScale: 0.85 },
    ],
  },

  server_cloud: {
    key: 'server_cloud',
    label: 'Servidor & Nuvem',
    category: 'engineering',
    niche: 'tecnologia',
    keywords: ['servidor', 'nuvem', 'cloud', 'infraestrutura'],
    strokes: [
      { points: rectPoints(0.2, 0.2, 0.6, 0.18), colorRole: 'marker', fillRole: 'white' },
      { points: rectPoints(0.2, 0.44, 0.6, 0.18), colorRole: 'marker', fillRole: 'accent_soft' },
      { points: rectPoints(0.2, 0.68, 0.6, 0.18), colorRole: 'marker', fillRole: 'white' },
      { points: [{ x: 0.28, y: 0.29 }, { x: 0.42, y: 0.29 }], colorRole: 'accent', lineWidthScale: 1.4 },
      { points: [{ x: 0.28, y: 0.53 }, { x: 0.42, y: 0.53 }], colorRole: 'accent', lineWidthScale: 1.4 },
      { points: [{ x: 0.28, y: 0.77 }, { x: 0.42, y: 0.77 }], colorRole: 'accent', lineWidthScale: 1.4 },
    ],
  },

  book_academy: {
    key: 'book_academy',
    label: 'Livro / Formação',
    category: 'education',
    niche: 'educacao',
    keywords: ['formacao', 'academia', 'livro', 'curso'],
    strokes: [
      { points: [{ x: 0.12, y: 0.24 }, { x: 0.5, y: 0.32 }, { x: 0.88, y: 0.24 }, { x: 0.88, y: 0.78 }, { x: 0.5, y: 0.86 }, { x: 0.12, y: 0.78 }, { x: 0.12, y: 0.24 }], colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.2 },
      { points: [{ x: 0.5, y: 0.32 }, { x: 0.5, y: 0.86 }], colorRole: 'marker', lineWidthScale: 1.2 },
      { points: [{ x: 0.2, y: 0.44 }, { x: 0.42, y: 0.48 }], colorRole: 'accent' },
      { points: [{ x: 0.2, y: 0.58 }, { x: 0.42, y: 0.62 }], colorRole: 'accent' },
      { points: [{ x: 0.58, y: 0.48 }, { x: 0.8, y: 0.44 }], colorRole: 'accent' },
      { points: [{ x: 0.58, y: 0.62 }, { x: 0.8, y: 0.58 }], colorRole: 'accent' },
    ],
  },

  check: {
    key: 'check',
    label: 'Validação / Sucesso',
    category: 'icon',
    niche: 'educacao',
    keywords: ['validacao', 'sucesso', 'concluido', 'check'],
    strokes: [
      { points: circlePoints(0.5, 0.5, 0.38, 22), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: [{ x: 0.3, y: 0.52 }, { x: 0.45, y: 0.68 }, { x: 0.72, y: 0.34 }], colorRole: 'accent', lineWidthScale: 1.6 },
    ],
  },

  // =========================================================================
  // HAND-DRAWN CHARACTERS (Stroke-by-stroke contour drawing!)
  // =========================================================================
  professor: {
    key: 'professor',
    label: 'Prof. Mateus',
    category: 'character',
    niche: 'personagens',
    keywords: ['professor', 'mentor', 'docente'],
    strokes: [
      { points: circlePoints(0.5, 0.24, 0.15, 20), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      { points: arcPoints(0.5, 0.2, 0.15, 0.13, Math.PI * 1.05, Math.PI * 1.95, 12), colorRole: 'marker', lineWidthScale: 1.5 },
      { points: arcPoints(0.5, 0.27, 0.06, 0.04, 0.15 * Math.PI, 0.85 * Math.PI, 8), colorRole: 'marker' },
      { points: [{ x: 0.28, y: 0.88 }, { x: 0.3, y: 0.44 }, { x: 0.7, y: 0.44 }, { x: 0.72, y: 0.88 }, { x: 0.28, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      { points: [{ x: 0.46, y: 0.44 }, { x: 0.54, y: 0.44 }, { x: 0.5, y: 0.68 }, { x: 0.46, y: 0.44 }], colorRole: 'accent', fillRole: 'accent_soft' },
      { points: [{ x: 0.3, y: 0.52 }, { x: 0.14, y: 0.46 }, { x: 0.08, y: 0.32 }], colorRole: 'marker', lineWidthScale: 1.3 },
    ],
  },

  engineer: {
    key: 'engineer',
    label: 'Eng. Wilson',
    category: 'character',
    niche: 'personagens',
    keywords: ['engenheiro', 'tecnico', 'especialista'],
    strokes: [
      { points: circlePoints(0.5, 0.26, 0.14, 18), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      { points: arcPoints(0.5, 0.22, 0.17, 0.14, Math.PI, Math.PI * 2, 14), colorRole: 'accent', fillRole: 'accent_soft', lineWidthScale: 1.3 },
      { points: [{ x: 0.28, y: 0.22 }, { x: 0.72, y: 0.22 }], colorRole: 'accent', lineWidthScale: 1.4 },
      { points: [{ x: 0.28, y: 0.88 }, { x: 0.3, y: 0.45 }, { x: 0.7, y: 0.45 }, { x: 0.72, y: 0.88 }, { x: 0.28, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      { points: [{ x: 0.7, y: 0.52 }, { x: 0.88, y: 0.42 }], colorRole: 'marker', lineWidthScale: 1.3 },
    ],
  },

  entrepreneur: {
    key: 'entrepreneur',
    label: 'Dra. Beatriz',
    category: 'character',
    niche: 'personagens',
    keywords: ['empresaria', 'medica', 'consultora', 'advogada'],
    strokes: [
      { points: circlePoints(0.5, 0.24, 0.15, 18), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      { points: arcPoints(0.5, 0.23, 0.18, 0.18, Math.PI * 0.85, Math.PI * 2.15, 14), colorRole: 'marker', lineWidthScale: 1.4 },
      { points: [{ x: 0.3, y: 0.88 }, { x: 0.32, y: 0.44 }, { x: 0.68, y: 0.44 }, { x: 0.7, y: 0.88 }, { x: 0.3, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      { points: [{ x: 0.32, y: 0.52 }, { x: 0.12, y: 0.38 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  student: {
    key: 'student',
    label: 'João (Aluno)',
    category: 'character',
    niche: 'personagens',
    keywords: ['aluno', 'estudante', 'jovem'],
    strokes: [
      { points: circlePoints(0.5, 0.25, 0.14, 18), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      { points: [{ x: 0.32, y: 0.88 }, { x: 0.34, y: 0.46 }, { x: 0.66, y: 0.46 }, { x: 0.68, y: 0.88 }, { x: 0.32, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      { points: [{ x: 0.66, y: 0.54 }, { x: 0.84, y: 0.34 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },
};

/**
 * Biblioteca completa HOT-M Whiteboard Studio 2.0:
 * 255+ ilustrações vetoriais desenhadas à mão, com 20+ ilustrações dedicadas por nicho.
 */
export const VECTOR_ASSETS: Record<string, VectorAssetDefinition> = {
  ...CORE_ENGINEERING_AND_CHARACTER_ASSETS,
  ...PACK_CULINARIA_SAUDE,
  ...PACK_MARKETING_TECH,
  ...PACK_FINANCAS_NEGOCIOS,
  ...PACK_EDUCACAO_DIREITO,
  ...PACK_AGRO_VIAGENS,
  ...PACK_ARTE_BELEZA_FE,
};

export const VECTOR_ASSET_LIST: VectorAssetDefinition[] = Object.values(VECTOR_ASSETS);

function normalizeForSearch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NICHE_DETECTION_HINTS: Record<VectorNiche, string[]> = {
  culinaria: ['culinaria', 'receita', 'cozinha', 'gastronomia', 'bolo', 'chef', 'comida', 'restaurante', 'cafe', 'confeitaria', 'padaria', 'salgado', 'doce', 'prato', 'moamba', 'calulu', 'funge', 'pizza', 'hamburguer', 'churrasco'],
  saude: ['saude', 'medico', 'clinica', 'treino', 'fitness', 'dieta', 'emagrec', 'nutricao', 'academia', 'ginasio', 'coracao', 'psicologia', 'yoga', 'meditacao', 'sono', 'enferm', 'dentista', 'farmacia', 'hospital', 'vacina'],
  marketing: ['marketing', 'vendas', 'trafego', 'anuncio', 'instagram', 'tiktok', 'whatsapp', 'youtube', 'funil', 'lead', 'afiliado', 'copywriting', 'redes sociais', 'ecommerce', 'loja', 'hotplace', 'branding'],
  tecnologia: ['tecnologia', 'programacao', 'codigo', 'software', 'saas', 'inteligencia artificial', 'ia', 'automacao', 'api', 'dados', 'sql', 'servidor', 'cloud', 'seguranca', 'app', 'site', 'python', 'devops'],
  financas: ['financas', 'dinheiro', 'kwanza', 'lucro', 'investimento', 'poupanca', 'bolsa', 'trading', 'banco', 'iban', 'multicaixa', 'orcamento', 'juros', 'imposto', 'renda', 'patrimonio', 'credito'],
  negocios: ['negocio', 'empresa', 'empreendedor', 'gestao', 'imobiliaria', 'imovel', 'corretor', 'construcao', 'equipa', 'lideranca', 'estrategia', 'logistica', 'consultoria', 'mentoria', 'parceria', 'apartamento'],
  educacao: ['curso', 'aula', 'ensino', 'estudo', 'ebook', 'livro', 'escola', 'universidade', 'idiomas', 'ingles', 'produtividade', 'tempo', 'habito', 'certificado', 'matematica', 'ciencia', 'concurso'],
  direito: ['direito', 'lei', 'advogado', 'juridico', 'contrato', 'tribunal', 'justica', 'imposto', 'agt', 'rh', 'recursos humanos', 'curriculo', 'emprego', 'entrevista', 'compliance', 'notario'],
  agricultura: ['agricultura', 'fazenda', 'campo', 'plantacao', 'colheita', 'pecuaria', 'gado', 'pesca', 'horta', 'energia solar', 'sustentabilidade', 'natureza', 'meio ambiente', 'reciclagem', 'clima', 'trator'],
  viagens: ['viagem', 'turismo', 'aviao', 'visto', 'passaporte', 'hotel', 'ferias', 'praia', 'carro', 'automovel', 'conducao', 'mecanica', 'transporte', 'importacao', 'navio', 'safari'],
  arte_musica: ['musica', 'canto', 'guitarra', 'piano', 'dj', 'podcast', 'oratoria', 'design', 'arte', 'pintura', 'cinema', 'edicao de video', 'fotografia', 'escrita', 'teatro', 'artesanato', 'kizomba', 'semba'],
  beleza_fe: ['beleza', 'maquilhagem', 'maquiagem', 'estetica', 'cabelo', 'moda', 'roupa', 'luxo', 'biblia', 'fe', 'igreja', 'deus', 'oracao', 'espiritualidade', 'casamento', 'motivacao', 'premio', 'salao'],
  engenharia: ['energia eletrica', 'alta tensao', 'subestacao', 'transformador', 'eletricidade', 'rede eletrica', 'poste'],
  personagens: ['personagem', 'apresentador', 'professor', 'engenheiro'],
};

/**
 * Identifica os nichos mais relevantes para um tema/título/texto.
 */
export function detectTopNichesForText(text: string, maxNiches = 2): VectorNiche[] {
  const norm = normalizeForSearch(text);
  const scored: Array<{ niche: VectorNiche; score: number }> = [];

  for (const [niche, hints] of Object.entries(NICHE_DETECTION_HINTS) as Array<[VectorNiche, string[]]>) {
    if (niche === 'personagens') continue;
    let score = 0;
    for (const h of hints) {
      if (norm.includes(h)) score += h.length >= 6 ? 3 : 2;
    }
    if (score > 0) scored.push({ niche, score });
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) return ['educacao', 'negocios'];
  return scored.slice(0, maxNiches).map((s) => s.niche);
}

/**
 * Retorna até `limit` chaves vetoriais recomendadas para o prompt da IA com base no nicho do projeto.
 */
export function getRecommendedAssetKeysForTopic(topicText: string, limit = 44): string[] {
  const topNiches = detectTopNichesForText(topicText, 2);
  const picked: string[] = [];
  const seen = new Set<string>();

  for (const niche of topNiches) {
    for (const asset of VECTOR_ASSET_LIST) {
      if (asset.niche === niche && asset.category !== 'character' && !seen.has(asset.key)) {
        picked.push(asset.key);
        seen.add(asset.key);
        if (picked.length >= limit) return picked;
      }
    }
  }

  for (const fallbackNiche of ['educacao', 'negocios'] as VectorNiche[]) {
    for (const asset of VECTOR_ASSET_LIST) {
      if (asset.niche === fallbackNiche && asset.category !== 'character' && !seen.has(asset.key)) {
        picked.push(asset.key);
        seen.add(asset.key);
        if (picked.length >= limit) return picked;
      }
    }
  }
  return picked;
}

/**
 * Motor semântico anti-repetição sobre TODAS as 255+ ilustrações da biblioteca.
 * Pontua correspondência de keywords + label + afinidade de nicho e garante
 * que nenhuma cena repita a ilustração já usada em cenas anteriores.
 */
export function pickBestVectorAssetKey(
  sceneText: string,
  usedKeys?: Set<string>,
  nicheContext?: string,
): string {
  const sceneNorm = normalizeForSearch(sceneText);
  const fullContextNorm = normalizeForSearch(`${nicheContext || ''} ${sceneText}`);
  const topNiches = detectTopNichesForText(fullContextNorm, 2);
  const primaryNiche = topNiches[0];
  const secondaryNiche = topNiches[1];

  const nonCharAssets = VECTOR_ASSET_LIST.filter((a) => a.category !== 'character');
  let bestKey: string | null = null;
  let bestScore = -1;

  for (const asset of nonCharAssets) {
    const alreadyUsed = usedKeys?.has(asset.key) ?? false;
    let score = 0;

    if (asset.niche === primaryNiche) score += 6;
    else if (secondaryNiche && asset.niche === secondaryNiche) score += 3;

    for (const kw of asset.keywords ?? []) {
      const kwNorm = normalizeForSearch(kw);
      if (kwNorm && sceneNorm.includes(kwNorm)) {
        score += 10;
      } else if (kwNorm && fullContextNorm.includes(kwNorm)) {
        score += 3;
      }
    }

    const labelNorm = normalizeForSearch(asset.label);
    for (const word of labelNorm.split(' ')) {
      if (word.length >= 4 && sceneNorm.includes(word)) {
        score += 5;
      }
    }

    if (alreadyUsed) {
      score -= 100;
    }

    if (score > bestScore) {
      bestScore = score;
      bestKey = asset.key;
    }
  }

  if (!bestKey || bestScore <= 0) {
    const nichePool = nonCharAssets.filter(
      (a) => (a.niche === primaryNiche || a.niche === secondaryNiche) && !(usedKeys?.has(a.key) ?? false),
    );
    if (nichePool.length > 0) {
      const pick = nichePool[(usedKeys?.size ?? 0) % nichePool.length]!;
      usedKeys?.add(pick.key);
      return pick.key;
    }
    const anyUnused = nonCharAssets.find((a) => !(usedKeys?.has(a.key) ?? false));
    if (anyUnused) {
      usedKeys?.add(anyUnused.key);
      return anyUnused.key;
    }
  }

  const chosen = bestKey || 'lightbulb_idea';
  usedKeys?.add(chosen);
  return chosen;
}

export function resolveVectorAsset(assetKey?: string): VectorAssetDefinition {
  if (assetKey && assetKey in VECTOR_ASSETS) {
    return VECTOR_ASSETS[assetKey]!;
  }
  const normalized = (assetKey || '').toLowerCase();
  if (normalized.includes('chart')) return VECTOR_ASSETS.growth_chart ?? VECTOR_ASSETS.rocket!;
  if (normalized.includes('empresaria') || normalized.includes('medica')) return VECTOR_ASSETS.entrepreneur!;
  if (normalized.includes('tecnico')) return VECTOR_ASSETS.engineer!;
  if (normalized.includes('estudante')) return VECTOR_ASSETS.student!;
  return VECTOR_ASSETS.lightbulb_idea!;
}
