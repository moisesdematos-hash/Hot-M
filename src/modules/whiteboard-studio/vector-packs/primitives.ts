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

export type VectorNiche =
  | 'culinaria'
  | 'saude'
  | 'marketing'
  | 'tecnologia'
  | 'financas'
  | 'negocios'
  | 'educacao'
  | 'direito'
  | 'agricultura'
  | 'viagens'
  | 'arte_musica'
  | 'beleza_fe'
  | 'engenharia'
  | 'personagens';

export const VECTOR_NICHE_META: Record<VectorNiche, { label: string; emoji: string }> = {
  culinaria: { label: 'Culinária & Gastronomia', emoji: '🍳' },
  saude: { label: 'Saúde, Nutrição & Fitness', emoji: '🩺' },
  marketing: { label: 'Marketing, Vendas & Redes', emoji: '📱' },
  tecnologia: { label: 'Tecnologia, IA & Código', emoji: '💻' },
  financas: { label: 'Finanças & Investimentos', emoji: '💰' },
  negocios: { label: 'Negócios, Gestão & Imóveis', emoji: '💼' },
  educacao: { label: 'Educação & Produtividade', emoji: '📚' },
  direito: { label: 'Direito, Contratos & RH', emoji: '⚖️' },
  agricultura: { label: 'Agricultura & Sustentabilidade', emoji: '🌱' },
  viagens: { label: 'Viagens, Turismo & Auto', emoji: '✈️' },
  arte_musica: { label: 'Música, Arte & Criatividade', emoji: '🎨' },
  beleza_fe: { label: 'Beleza, Moda, Fé & Prémios', emoji: '✨' },
  engenharia: { label: 'Energia & Engenharia', emoji: '⚡' },
  personagens: { label: 'Personagens & Apresentadores', emoji: '🧑‍🏫' },
};

export interface VectorAssetDefinition {
  key: string;
  label: string;
  category: 'engineering' | 'business' | 'education' | 'character' | 'icon';
  niche?: VectorNiche;
  keywords?: string[];
  strokes: VectorStroke[];
}

export function circlePoints(cx: number, cy: number, r: number, steps = 18): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

export function ellipsePoints(cx: number, cy: number, rx: number, ry: number, steps = 18): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

export function arcPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
  steps = 12,
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + (i / steps) * (endAngle - startAngle);
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

export function rectPoints(x: number, y: number, w: number, h: number): StrokePoint[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
    { x, y },
  ];
}

export function polyPoints(pairs: Array<[number, number]>, close = false): StrokePoint[] {
  const pts = pairs.map(([x, y]) => ({ x, y }));
  if (close && pts.length > 0) pts.push({ ...pts[0]! });
  return pts;
}

export function starPoints(cx: number, cy: number, outerR: number, innerR: number, spikes = 5): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i / (spikes * 2)) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

export function wavePoints(
  x1: number,
  y: number,
  x2: number,
  amplitude: number,
  cycles = 2,
  steps = 16,
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      x: x1 + (x2 - x1) * t,
      y: y + Math.sin(t * Math.PI * 2 * cycles) * amplitude,
    });
  }
  return pts;
}

export function stroke(
  pairs: Array<[number, number]>,
  opts?: {
    role?: 'marker' | 'accent' | 'secondary';
    fill?: 'none' | 'accent_soft' | 'white' | 'skin' | 'outfit';
    w?: number;
    close?: boolean;
  },
): VectorStroke {
  return {
    points: polyPoints(pairs, opts?.close ?? false),
    colorRole: opts?.role ?? 'marker',
    fillRole: opts?.fill ?? 'none',
    lineWidthScale: opts?.w ?? 1.25,
    closed: opts?.close,
  };
}
