export interface StrokePoint {
  x: number;
  y: number;
}

export interface VectorStroke {
  points: StrokePoint[];
  /** Optional stroke color override; defaults to markerColor or accentColor */
  colorRole?: 'marker' | 'accent' | 'secondary';
  /** Optional subtle fill revealed after outline completes */
  fillRole?: 'none' | 'accent_soft' | 'white' | 'skin' | 'outfit';
  lineWidthScale?: number;
  closed?: boolean;
}

export interface VectorAssetDefinition {
  key: string;
  label: string;
  category: 'engineering' | 'business' | 'education' | 'character' | 'icon';
  strokes: VectorStroke[];
}

function circlePoints(cx: number, cy: number, r: number, steps = 20): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function arcPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
  steps = 14
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + (i / steps) * (endAngle - startAngle);
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

function rectPoints(x: number, y: number, w: number, h: number): StrokePoint[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
    { x, y },
  ];
}

export const VECTOR_ASSETS: Record<string, VectorAssetDefinition> = {
  // =========================================================================
  // ENGINEERING & POWER DISTRIBUTION (Progressive Technical Illustrations)
  // =========================================================================
  power_tower: {
    key: 'power_tower',
    label: 'Torre de Alta Tensão',
    category: 'engineering',
    strokes: [
      // Left & right main tapered legs
      { points: [{ x: 0.22, y: 0.96 }, { x: 0.44, y: 0.08 }, { x: 0.56, y: 0.08 }, { x: 0.78, y: 0.96 }], colorRole: 'marker', lineWidthScale: 1.2 },
      // Top crown
      { points: [{ x: 0.44, y: 0.08 }, { x: 0.5, y: 0.02 }, { x: 0.56, y: 0.08 }], colorRole: 'marker' },
      // Upper cross-arm
      { points: [{ x: 0.14, y: 0.24 }, { x: 0.86, y: 0.24 }, { x: 0.72, y: 0.18 }, { x: 0.28, y: 0.18 }, { x: 0.14, y: 0.24 }], colorRole: 'marker', fillRole: 'accent_soft' },
      // Lower cross-arm
      { points: [{ x: 0.08, y: 0.44 }, { x: 0.92, y: 0.44 }, { x: 0.76, y: 0.37 }, { x: 0.24, y: 0.37 }, { x: 0.08, y: 0.44 }], colorRole: 'marker', fillRole: 'accent_soft' },
      // Truss X-bracing
      { points: [{ x: 0.36, y: 0.44 }, { x: 0.68, y: 0.68 }, { x: 0.3, y: 0.68 }, { x: 0.64, y: 0.44 }], colorRole: 'marker', lineWidthScale: 0.85 },
      { points: [{ x: 0.3, y: 0.68 }, { x: 0.76, y: 0.94 }, { x: 0.24, y: 0.94 }, { x: 0.7, y: 0.68 }], colorRole: 'marker', lineWidthScale: 0.85 },
      // Ceramic insulators hanging on arms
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
    strokes: [
      // Perimeter fence base
      { points: rectPoints(0.06, 0.58, 0.88, 0.36), colorRole: 'marker', fillRole: 'white' },
      // Control building
      { points: rectPoints(0.12, 0.38, 0.34, 0.56), colorRole: 'marker', fillRole: 'accent_soft' },
      { points: rectPoints(0.22, 0.68, 0.14, 0.26), colorRole: 'marker' },
      // High-voltage gantry & busbars
      { points: [{ x: 0.54, y: 0.94 }, { x: 0.54, y: 0.16 }, { x: 0.88, y: 0.16 }, { x: 0.88, y: 0.94 }], colorRole: 'marker', lineWidthScale: 1.15 },
      { points: [{ x: 0.54, y: 0.32 }, { x: 0.88, y: 0.32 }], colorRole: 'accent', lineWidthScale: 1.2 },
      // Circuit breakers / insulators
      { points: [{ x: 0.64, y: 0.32 }, { x: 0.64, y: 0.58 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.78, y: 0.32 }, { x: 0.78, y: 0.58 }], colorRole: 'accent', lineWidthScale: 1.3 },
      // Lightning bolt emblem on control house
      { points: [{ x: 0.31, y: 0.43 }, { x: 0.25, y: 0.53 }, { x: 0.31, y: 0.53 }, { x: 0.27, y: 0.63 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  transformer: {
    key: 'transformer',
    label: 'Transformador',
    category: 'engineering',
    strokes: [
      // Main tank body
      { points: rectPoints(0.2, 0.34, 0.6, 0.58), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      // Cooling fins left & right
      { points: rectPoints(0.1, 0.42, 0.1, 0.42), colorRole: 'marker' },
      { points: rectPoints(0.8, 0.42, 0.1, 0.42), colorRole: 'marker' },
      // 3 HV Bushings on top
      { points: [{ x: 0.34, y: 0.34 }, { x: 0.34, y: 0.12 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.5, y: 0.34 }, { x: 0.5, y: 0.08 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.66, y: 0.34 }, { x: 0.66, y: 0.12 }], colorRole: 'accent', lineWidthScale: 1.5 },
      // Coil symbol inside
      { points: circlePoints(0.43, 0.63, 0.12, 16), colorRole: 'marker', lineWidthScale: 1.0 },
      { points: circlePoints(0.57, 0.63, 0.12, 16), colorRole: 'accent', lineWidthScale: 1.0 },
    ],
  },

  utility_pole: {
    key: 'utility_pole',
    label: 'Poste de Distribuição',
    category: 'engineering',
    strokes: [
      // Vertical pole
      { points: [{ x: 0.47, y: 0.96 }, { x: 0.48, y: 0.1 }, { x: 0.52, y: 0.1 }, { x: 0.53, y: 0.96 }], colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.15 },
      // Crossbar
      { points: [{ x: 0.18, y: 0.22 }, { x: 0.82, y: 0.22 }], colorRole: 'marker', lineWidthScale: 1.4 },
      // Diagonal braces
      { points: [{ x: 0.32, y: 0.22 }, { x: 0.5, y: 0.36 }, { x: 0.68, y: 0.22 }], colorRole: 'marker', lineWidthScale: 0.9 },
      // Insulators
      { points: [{ x: 0.24, y: 0.22 }, { x: 0.24, y: 0.15 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.5, y: 0.22 }, { x: 0.5, y: 0.15 }], colorRole: 'accent', lineWidthScale: 1.5 },
      { points: [{ x: 0.76, y: 0.22 }, { x: 0.76, y: 0.15 }], colorRole: 'accent', lineWidthScale: 1.5 },
      // Pole-mounted cylinder transformer
      { points: rectPoints(0.54, 0.36, 0.18, 0.24), colorRole: 'marker', fillRole: 'accent_soft' },
    ],
  },

  house: {
    key: 'house',
    label: 'Residência',
    category: 'engineering',
    strokes: [
      // Roof triangle
      { points: [{ x: 0.08, y: 0.46 }, { x: 0.5, y: 0.12 }, { x: 0.92, y: 0.46 }], colorRole: 'accent', lineWidthScale: 1.3 },
      // Main walls
      { points: rectPoints(0.18, 0.46, 0.64, 0.48), colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.15 },
      // Door
      { points: rectPoints(0.42, 0.64, 0.16, 0.3), colorRole: 'marker', fillRole: 'accent_soft' },
      // Left & right windows
      { points: rectPoints(0.24, 0.56, 0.12, 0.14), colorRole: 'marker' },
      { points: rectPoints(0.64, 0.56, 0.12, 0.14), colorRole: 'marker' },
      // Chimney
      { points: [{ x: 0.7, y: 0.28 }, { x: 0.7, y: 0.15 }, { x: 0.78, y: 0.15 }, { x: 0.78, y: 0.35 }], colorRole: 'marker' },
    ],
  },

  building: {
    key: 'building',
    label: 'Edifício Empresarial',
    category: 'engineering',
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

  solar_panel: {
    key: 'solar_panel',
    label: 'Painel Solar',
    category: 'engineering',
    strokes: [
      { points: circlePoints(0.78, 0.2, 0.1, 14), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: [{ x: 0.12, y: 0.68 }, { x: 0.28, y: 0.32 }, { x: 0.84, y: 0.32 }, { x: 0.68, y: 0.68 }, { x: 0.12, y: 0.68 }], colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: [{ x: 0.2, y: 0.5 }, { x: 0.76, y: 0.5 }], colorRole: 'marker' },
      { points: [{ x: 0.46, y: 0.32 }, { x: 0.3, y: 0.68 }], colorRole: 'marker' },
      { points: [{ x: 0.64, y: 0.32 }, { x: 0.48, y: 0.68 }], colorRole: 'marker' },
      { points: [{ x: 0.45, y: 0.68 }, { x: 0.45, y: 0.92 }, { x: 0.28, y: 0.92 }, { x: 0.62, y: 0.92 }], colorRole: 'marker', lineWidthScale: 1.2 },
    ],
  },

  // =========================================================================
  // BUSINESS, EDUCATION & TECH VECTOR ILLUSTRATIONS
  // =========================================================================
  lightbulb_idea: {
    key: 'lightbulb_idea',
    label: 'Lâmpada / Ideia',
    category: 'education',
    strokes: [
      { points: arcPoints(0.5, 0.42, 0.26, 0.26, -Math.PI * 1.15, Math.PI * 0.15, 22), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: [{ x: 0.36, y: 0.64 }, { x: 0.38, y: 0.78 }, { x: 0.62, y: 0.78 }, { x: 0.64, y: 0.64 }], colorRole: 'marker' },
      { points: [{ x: 0.4, y: 0.85 }, { x: 0.6, y: 0.85 }], colorRole: 'marker', lineWidthScale: 1.3 },
      { points: [{ x: 0.43, y: 0.92 }, { x: 0.57, y: 0.92 }], colorRole: 'marker', lineWidthScale: 1.3 },
      // Rays
      { points: [{ x: 0.5, y: 0.04 }, { x: 0.5, y: 0.12 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.14, y: 0.42 }, { x: 0.21, y: 0.42 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.79, y: 0.42 }, { x: 0.86, y: 0.42 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.24, y: 0.16 }, { x: 0.3, y: 0.22 }], colorRole: 'accent', lineWidthScale: 1.3 },
      { points: [{ x: 0.76, y: 0.16 }, { x: 0.7, y: 0.22 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  brain: {
    key: 'brain',
    label: 'Cérebro / Aprendizagem',
    category: 'education',
    strokes: [
      { points: arcPoints(0.38, 0.48, 0.24, 0.32, Math.PI * 0.5, Math.PI * 1.5, 18), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: arcPoints(0.62, 0.48, 0.24, 0.32, -Math.PI * 0.5, Math.PI * 0.5, 18), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.2 },
      { points: [{ x: 0.5, y: 0.18 }, { x: 0.5, y: 0.8 }], colorRole: 'marker' },
      { points: arcPoints(0.36, 0.38, 0.1, 0.08, 0, Math.PI, 10), colorRole: 'accent' },
      { points: arcPoints(0.64, 0.56, 0.1, 0.08, Math.PI, Math.PI * 2, 10), colorRole: 'accent' },
    ],
  },

  rocket: {
    key: 'rocket',
    label: 'Foguetão / Crescimento',
    category: 'business',
    strokes: [
      { points: [{ x: 0.5, y: 0.06 }, { x: 0.66, y: 0.32 }, { x: 0.64, y: 0.72 }, { x: 0.36, y: 0.72 }, { x: 0.34, y: 0.32 }, { x: 0.5, y: 0.06 }], colorRole: 'marker', fillRole: 'white', lineWidthScale: 1.2 },
      { points: circlePoints(0.5, 0.38, 0.09, 14), colorRole: 'accent', fillRole: 'accent_soft' },
      { points: [{ x: 0.36, y: 0.56 }, { x: 0.2, y: 0.76 }, { x: 0.36, y: 0.72 }], colorRole: 'accent', fillRole: 'accent_soft' },
      { points: [{ x: 0.64, y: 0.56 }, { x: 0.8, y: 0.76 }, { x: 0.64, y: 0.72 }], colorRole: 'accent', fillRole: 'accent_soft' },
      { points: [{ x: 0.42, y: 0.74 }, { x: 0.5, y: 0.94 }, { x: 0.58, y: 0.74 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  money: {
    key: 'money',
    label: 'Finanças / Kwanza',
    category: 'business',
    strokes: [
      { points: circlePoints(0.5, 0.5, 0.38, 24), colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.3 },
      { points: circlePoints(0.5, 0.5, 0.3, 20), colorRole: 'accent', lineWidthScale: 0.9 },
      // Stylized K
      { points: [{ x: 0.36, y: 0.32 }, { x: 0.36, y: 0.68 }], colorRole: 'marker', lineWidthScale: 1.4 },
      { points: [{ x: 0.54, y: 0.32 }, { x: 0.36, y: 0.5 }, { x: 0.54, y: 0.68 }], colorRole: 'marker', lineWidthScale: 1.4 },
      // z
      { points: [{ x: 0.58, y: 0.46 }, { x: 0.7, y: 0.46 }, { x: 0.58, y: 0.66 }, { x: 0.7, y: 0.66 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },

  target: {
    key: 'target',
    label: 'Alvo / Meta',
    category: 'business',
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
    label: 'Segurança / Proteção',
    category: 'business',
    strokes: [
      { points: [{ x: 0.5, y: 0.08 }, { x: 0.84, y: 0.22 }, { x: 0.78, y: 0.62 }, { x: 0.5, y: 0.92 }, { x: 0.22, y: 0.62 }, { x: 0.16, y: 0.22 }, { x: 0.5, y: 0.08 }], colorRole: 'marker', fillRole: 'accent_soft', lineWidthScale: 1.25 },
      { points: [{ x: 0.34, y: 0.5 }, { x: 0.46, y: 0.64 }, { x: 0.68, y: 0.36 }], colorRole: 'accent', lineWidthScale: 1.5 },
    ],
  },

  globe: {
    key: 'globe',
    label: 'Mercado Global',
    category: 'business',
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
    strokes: [
      { points: circlePoints(0.5, 0.24, 0.15, 20), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      { points: arcPoints(0.5, 0.2, 0.15, 0.13, Math.PI * 1.05, Math.PI * 1.95, 12), colorRole: 'marker', lineWidthScale: 1.5 },
      { points: arcPoints(0.5, 0.27, 0.06, 0.04, 0.15 * Math.PI, 0.85 * Math.PI, 8), colorRole: 'marker' },
      // Torso jacket
      { points: [{ x: 0.28, y: 0.88 }, { x: 0.3, y: 0.44 }, { x: 0.7, y: 0.44 }, { x: 0.72, y: 0.88 }, { x: 0.28, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      // Tie
      { points: [{ x: 0.46, y: 0.44 }, { x: 0.54, y: 0.44 }, { x: 0.5, y: 0.68 }, { x: 0.46, y: 0.44 }], colorRole: 'accent', fillRole: 'accent_soft' },
      // Explaining pointing arm
      { points: [{ x: 0.3, y: 0.52 }, { x: 0.14, y: 0.46 }, { x: 0.08, y: 0.32 }], colorRole: 'marker', lineWidthScale: 1.3 },
    ],
  },

  engineer: {
    key: 'engineer',
    label: 'Eng. Wilson',
    category: 'character',
    strokes: [
      { points: circlePoints(0.5, 0.26, 0.14, 18), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      // Safety helmet
      { points: arcPoints(0.5, 0.22, 0.17, 0.14, Math.PI, Math.PI * 2, 14), colorRole: 'accent', fillRole: 'accent_soft', lineWidthScale: 1.3 },
      { points: [{ x: 0.28, y: 0.22 }, { x: 0.72, y: 0.22 }], colorRole: 'accent', lineWidthScale: 1.4 },
      // Vest torso
      { points: [{ x: 0.28, y: 0.88 }, { x: 0.3, y: 0.45 }, { x: 0.7, y: 0.45 }, { x: 0.72, y: 0.88 }, { x: 0.28, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      { points: [{ x: 0.7, y: 0.52 }, { x: 0.88, y: 0.42 }], colorRole: 'marker', lineWidthScale: 1.3 },
    ],
  },

  entrepreneur: {
    key: 'entrepreneur',
    label: 'Dra. Beatriz',
    category: 'character',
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
    strokes: [
      { points: circlePoints(0.5, 0.25, 0.14, 18), colorRole: 'marker', fillRole: 'skin', lineWidthScale: 1.2 },
      { points: [{ x: 0.32, y: 0.88 }, { x: 0.34, y: 0.46 }, { x: 0.66, y: 0.46 }, { x: 0.68, y: 0.88 }, { x: 0.32, y: 0.88 }], colorRole: 'marker', fillRole: 'outfit', lineWidthScale: 1.2 },
      { points: [{ x: 0.66, y: 0.54 }, { x: 0.84, y: 0.34 }], colorRole: 'accent', lineWidthScale: 1.3 },
    ],
  },
};

export const VECTOR_ASSET_LIST: VectorAssetDefinition[] = Object.values(VECTOR_ASSETS);

export function resolveVectorAsset(assetKey?: string): VectorAssetDefinition {
  if (assetKey && assetKey in VECTOR_ASSETS) {
    return VECTOR_ASSETS[assetKey]!;
  }
  const normalized = (assetKey || '').toLowerCase();
  if (normalized.includes('chart')) return VECTOR_ASSETS.rocket!;
  if (normalized.includes('empresaria') || normalized.includes('medica')) return VECTOR_ASSETS.entrepreneur!;
  if (normalized.includes('tecnico')) return VECTOR_ASSETS.engineer!;
  if (normalized.includes('estudante')) return VECTOR_ASSETS.student!;
  return VECTOR_ASSETS.lightbulb_idea!;
}
