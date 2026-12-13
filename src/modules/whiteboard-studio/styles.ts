import type { WhiteboardStyleConfig, WhiteboardStyleId } from './types';

export interface WhiteboardStylePreset {
  id: WhiteboardStyleId;
  name: string;
  tagline: string;
  bestFor: string;
  paperPattern: 'dots' | 'blueprint' | 'clean' | 'sketch_grain' | 'grid';
  config: WhiteboardStyleConfig;
}

export const WHITEBOARD_STYLE_PRESETS: Record<WhiteboardStyleId, WhiteboardStylePreset> = {
  CLASSIC_BW: {
    id: 'CLASSIC_BW',
    name: 'Whiteboard Clássico P&B',
    tagline: 'Quadro branco puro com marcador preto de alto contraste',
    bestFor: 'Explicações diretas, aulas rápidas e vídeos estilo canal educativo clássico',
    paperPattern: 'clean',
    config: {
      styleId: 'CLASSIC_BW',
      backgroundColor: '#ffffff',
      markerColor: '#0f172a',
      accentColor: '#334155',
      strokeWidth: 3.5,
      handStyle: 'CLASSIC_HAND',
      illustrationStyle: 'SKETCH',
      handwrittenFont: '"Caveat", "Segoe Print", "Comic Sans MS", cursive',
      drawSpeed: 1.0,
      showGrid: false,
    },
  },
  COLOR_ACCENTS: {
    id: 'COLOR_ACCENTS',
    name: 'Whiteboard com Detalhes Coloridos',
    tagline: 'Traço preto nítido com destaques vibrantes em laranja e azul',
    bestFor: 'Cursos digitais, vendas educativas e retenção visual máxima',
    paperPattern: 'dots',
    config: {
      styleId: 'COLOR_ACCENTS',
      backgroundColor: '#fffdfb',
      markerColor: '#0f172a',
      accentColor: '#ea580c',
      strokeWidth: 3.5,
      handStyle: 'CLASSIC_HAND',
      illustrationStyle: 'SKETCH',
      handwrittenFont: '"Caveat", "Segoe Print", cursive',
      drawSpeed: 1.0,
      showGrid: true,
    },
  },
  EDUCATIONAL: {
    id: 'EDUCATIONAL',
    name: 'Whiteboard Educativo',
    tagline: 'Fundo marfim suave, verde pedagógico e hierarquia de sala de aula',
    bestFor: 'Aulas completas, tutoriais passo a passo e formação académica',
    paperPattern: 'dots',
    config: {
      styleId: 'EDUCATIONAL',
      backgroundColor: '#fcfbf7',
      markerColor: '#1e293b',
      accentColor: '#059669',
      strokeWidth: 3.5,
      handStyle: 'ILLUSTRATED_HAND',
      illustrationStyle: 'CLEAN_VECTOR',
      handwrittenFont: '"Patrick Hand", "Segoe Print", system-ui, sans-serif',
      drawSpeed: 0.95,
      showGrid: true,
    },
  },
  CORPORATE: {
    id: 'CORPORATE',
    name: 'Whiteboard Empresarial',
    tagline: 'Estética executiva em azul-marinho para apresentações e B2B',
    bestFor: 'Apresentações empresariais, finanças, pitch decks e onboarding',
    paperPattern: 'clean',
    config: {
      styleId: 'CORPORATE',
      backgroundColor: '#f8fafc',
      markerColor: '#0f172a',
      accentColor: '#1d4ed8',
      strokeWidth: 3.0,
      handStyle: 'TECH_PEN',
      illustrationStyle: 'CLEAN_VECTOR',
      handwrittenFont: '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif',
      drawSpeed: 1.1,
      showGrid: false,
    },
  },
  TECHNICAL: {
    id: 'TECHNICAL',
    name: 'Whiteboard Técnico',
    tagline: 'Grelha milimetrada de engenharia para esquemas elétricos e sistemas',
    bestFor: 'Engenharia, energia elétrica, arquitetura de software e processos industriais',
    paperPattern: 'blueprint',
    config: {
      styleId: 'TECHNICAL',
      backgroundColor: '#f0f7ff',
      markerColor: '#0c4a6e',
      accentColor: '#0284c7',
      strokeWidth: 2.8,
      handStyle: 'TECH_PEN',
      illustrationStyle: 'TECHNICAL_BLUEPRINT',
      handwrittenFont: '"JetBrains Mono", "Consolas", monospace',
      drawSpeed: 1.0,
      showGrid: true,
    },
  },
  CHARACTERS: {
    id: 'CHARACTERS',
    name: 'Whiteboard com Personagens',
    tagline: 'Narrativa envolvente com instrutores ilustrados e balões de ideias',
    bestFor: 'Storytelling, marketing explicativo e aulas cativantes',
    paperPattern: 'clean',
    config: {
      styleId: 'CHARACTERS',
      backgroundColor: '#fffdf7',
      markerColor: '#18181b',
      accentColor: '#7c3aed',
      strokeWidth: 3.8,
      handStyle: 'ILLUSTRATED_HAND',
      illustrationStyle: 'SKETCH',
      handwrittenFont: '"Comic Neue", "Segoe Print", cursive',
      drawSpeed: 1.0,
      showGrid: false,
    },
  },
  ANIMATED_SKETCH: {
    id: 'ANIMATED_SKETCH',
    name: 'Sketch Animado',
    tagline: 'Textura de caderno de esboços com traço artístico expressivo',
    bestFor: 'Ideias criativas, resumos de livros e vídeos virais no YouTube',
    paperPattern: 'sketch_grain',
    config: {
      styleId: 'ANIMATED_SKETCH',
      backgroundColor: '#faf6ee',
      markerColor: '#292524',
      accentColor: '#d97706',
      strokeWidth: 4.0,
      handStyle: 'CLASSIC_HAND',
      illustrationStyle: 'SKETCH',
      handwrittenFont: '"Caveat", "Segoe Print", cursive',
      drawSpeed: 0.9,
      showGrid: false,
    },
  },
  HAND_DRAWN_INFOGRAPHIC: {
    id: 'HAND_DRAWN_INFOGRAPHIC',
    name: 'Infográfico Desenhado à Mão',
    tagline: 'Fluxogramas, mapas mentais e gráficos estatísticos feitos à mão',
    bestFor: 'Dados, comparações, resumos visuais e relatórios animados',
    paperPattern: 'grid',
    config: {
      styleId: 'HAND_DRAWN_INFOGRAPHIC',
      backgroundColor: '#ffffff',
      markerColor: '#1e293b',
      accentColor: '#e11d48',
      strokeWidth: 3.2,
      handStyle: 'ILLUSTRATED_HAND',
      illustrationStyle: 'CLEAN_VECTOR',
      handwrittenFont: '"Plus Jakarta Sans", "Segoe UI", sans-serif',
      drawSpeed: 1.05,
      showGrid: true,
    },
  },
};

export const WHITEBOARD_STYLE_LIST: WhiteboardStylePreset[] = Object.values(WHITEBOARD_STYLE_PRESETS);

export function getWhiteboardStylePreset(styleId?: WhiteboardStyleId | string | null): WhiteboardStylePreset {
  if (styleId && styleId in WHITEBOARD_STYLE_PRESETS) {
    return WHITEBOARD_STYLE_PRESETS[styleId as WhiteboardStyleId];
  }
  return WHITEBOARD_STYLE_PRESETS.COLOR_ACCENTS;
}
