import { z } from 'zod';

/**
 * WHITEBOARD STUDIO 2.0 — Canonical Document & Animation Model
 *
 * Virtual coordinate space: 1920 × 1080 (16:9 reference) scaled crisply to
 * 720p, 1080p, 4K, 9:16, or 1:1 with zero pixelation.
 */

export const WhiteboardCreationModeEnum = z.enum(['IDEA', 'TEXT', 'DOCUMENT', 'SCRIPT']);
export type WhiteboardCreationMode = z.infer<typeof WhiteboardCreationModeEnum>;

export const WhiteboardStyleIdEnum = z.enum([
  'CLASSIC_BW',
  'COLOR_ACCENTS',
  'EDUCATIONAL',
  'CORPORATE',
  'TECHNICAL',
  'CHARACTERS',
  'ANIMATED_SKETCH',
  'HAND_DRAWN_INFOGRAPHIC',
]);
export type WhiteboardStyleId = z.infer<typeof WhiteboardStyleIdEnum>;

export const HandStyleEnum = z.enum([
  'REALISTIC_HAND',
  'AI_HOLOGRAM_LASER',
  'GOLD_QUILL',
  'CLASSIC_HAND',
  'ILLUSTRATED_HAND',
  'TECH_PEN',
  'NONE',
]);
export type HandStyle = z.infer<typeof HandStyleEnum>;

export const IllustrationStyleEnum = z.enum([
  'SKETCH',
  'CLEAN_VECTOR',
  'TECHNICAL_BLUEPRINT',
]);
export type IllustrationStyle = z.infer<typeof IllustrationStyleEnum>;

export const WhiteboardElementTypeEnum = z.enum([
  'drawing',
  'illustration',
  'text',
  'title',
  'arrow',
  'line',
  'circle',
  'diagram',
  'chart',
  'flowchart',
  'mindmap',
  'technical_schematic',
  'character',
  'icon',
  'shape',
]);
export type WhiteboardElementType = z.infer<typeof WhiteboardElementTypeEnum>;

export const ElementAnimationTypeEnum = z.enum([
  'draw_stroke',
  'write_text',
  'flow_arrow',
  'pop_in',
  'slide_in',
]);
export type ElementAnimationType = z.infer<typeof ElementAnimationTypeEnum>;

export const WhiteboardTransitionEnum = z.enum(['fade', 'slide', 'wipe', 'zoom', 'none']);
export type WhiteboardTransition = z.infer<typeof WhiteboardTransitionEnum>;

export const VoiceLocaleEnum = z.enum([
  'pt-PT',
  'pt-BR',
  'pt-AO',
  'en-US',
  'es-ES',
  'fr-FR',
]);
export type VoiceLocale = z.infer<typeof VoiceLocaleEnum>;

export const BackgroundMusicTrackEnum = z.enum([
  'none',
  'calm_study',
  'corporate_pulse',
  'tech_ambient',
  'inspiring_acoustic',
]);
export type BackgroundMusicTrack = z.infer<typeof BackgroundMusicTrackEnum>;

export const ExportResolutionEnum = z.enum(['720p', '1080p', '4k']);
export type ExportResolution = z.infer<typeof ExportResolutionEnum>;

export const WhiteboardAspectRatioEnum = z.enum(['16:9', '9:16', '1:1', '4:5', '4:3', '21:9']);
export type WhiteboardAspectRatio = z.infer<typeof WhiteboardAspectRatioEnum>;

export const WHITEBOARD_ASPECT_RATIO_OPTIONS: Array<{
  value: WhiteboardAspectRatio;
  label: string;
  shortLabel: string;
}> = [
  { value: '16:9', label: '🖥️ 16:9 — YouTube / Aula / VSL (Horizontal)', shortLabel: '🖥️ 16:9 YouTube' },
  { value: '9:16', label: '📱 9:16 — Reels / TikTok / Status / Shorts (Vertical)', shortLabel: '📱 9:16 Reels' },
  { value: '1:1', label: '🟦 1:1 — Feed Quadrado (Instagram / Facebook / LinkedIn)', shortLabel: '🟦 1:1 Quadrado' },
  { value: '4:5', label: '📸 4:5 — Feed Retrato (Instagram / Meta Ads)', shortLabel: '📸 4:5 Feed' },
  { value: '4:3', label: '📊 4:3 — Apresentação / Slide / Tablet', shortLabel: '📊 4:3 Slide' },
  { value: '21:9', label: '🎬 21:9 — Cinema Widescreen / Banner', shortLabel: '🎬 21:9 Cinema' },
];

export const BoardSurfaceEnum = z.enum(['WHITEBOARD', 'CHALKBOARD', 'GLASSBOARD', 'KRAFT_PAPER']);
export type BoardSurface = z.infer<typeof BoardSurfaceEnum>;

export const SubtitleStyleEnum = z.enum(['VIRAL_REELS', 'EDUCATIONAL', 'CLASSIC', 'NONE']);
export type SubtitleStyle = z.infer<typeof SubtitleStyleEnum>;

export const WhiteboardElementSchema = z.object({
  id: z.string(),
  type: WhiteboardElementTypeEnum,
  label: z.string().default('Elemento'),
  /** Virtual canvas coordinates (1920 × 1080 base) */
  x: z.number(),
  y: z.number(),
  width: z.number().min(16).default(240),
  height: z.number().min(16).default(160),
  rotation: z.number().default(0),
  /** Timing inside the scene (seconds) */
  startTimeSec: z.number().min(0).default(0),
  durationSec: z.number().min(0.2).default(1.8),
  animationType: ElementAnimationTypeEnum.default('draw_stroke'),
  color: z.string().optional(),
  fillColor: z.string().optional(),
  strokeWidth: z.number().min(1).max(16).optional(),
  text: z.string().optional(),
  fontSize: z.number().min(12).max(120).optional(),
  /** Vector illustration / icon / character asset key */
  assetKey: z.string().optional(),
  /** Optional polyline points (relative or absolute for cables, arrows, custom paths) */
  points: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
  /** Optional structured items for charts, flowcharts, mindmaps, diagrams */
  items: z
    .array(
      z.object({
        label: z.string(),
        value: z.number().optional(),
        detail: z.string().optional(),
      })
    )
    .optional(),
});
export type WhiteboardElement = z.infer<typeof WhiteboardElementSchema>;

export const WhiteboardSceneV2Schema = z.object({
  id: z.string(),
  sceneNumber: z.number().int().min(1),
  title: z.string().min(1),
  pedagogicalGoal: z.string().default('Explicar o conceito central desta etapa com clareza visual'),
  narration: z.string().default(''),
  subtitleText: z.string().default(''),
  startTimeSec: z.number().min(0).default(0),
  durationSeconds: z.number().min(2).max(120).default(8),
  transition: WhiteboardTransitionEnum.default('fade'),
  backgroundOverride: z.string().optional(),
  customAudioDataUrl: z.string().optional(),
  elements: z.array(WhiteboardElementSchema).default([]),
});
export type WhiteboardSceneV2 = z.infer<typeof WhiteboardSceneV2Schema>;

export const WhiteboardStyleConfigSchema = z.object({
  styleId: WhiteboardStyleIdEnum.default('COLOR_ACCENTS'),
  backgroundColor: z.string().default('#ffffff'),
  markerColor: z.string().default('#111827'),
  accentColor: z.string().default('#ea580c'),
  strokeWidth: z.number().min(1.5).max(10).default(3.5),
  handStyle: HandStyleEnum.default('CLASSIC_HAND'),
  illustrationStyle: IllustrationStyleEnum.default('SKETCH'),
  handwrittenFont: z.string().default('"Caveat", "Comic Sans MS", "Segoe Print", cursive'),
  drawSpeed: z.number().min(0.5).max(2.0).default(1.0),
  showGrid: z.boolean().default(true),
  boardSurface: BoardSurfaceEnum.optional(),
  cinematicCamera: z.boolean().optional(),
  subtitleStyle: SubtitleStyleEnum.optional(),
  watermarkText: z.string().max(60).optional(),
});
export type WhiteboardStyleConfig = z.infer<typeof WhiteboardStyleConfigSchema>;

export const WhiteboardAudioConfigSchema = z.object({
  voiceEnabled: z.boolean().default(true),
  voiceLocale: VoiceLocaleEnum.default('pt-PT'),
  voiceName: z.string().optional(),
  voiceRate: z.number().min(0.7).max(1.4).default(1.0),
  voicePitch: z.number().min(0.8).max(1.2).default(1.0),
  pauseBetweenScenesMs: z.number().int().min(0).max(3000).default(450),
  backgroundMusicTrack: BackgroundMusicTrackEnum.default('calm_study'),
  backgroundMusicVolume: z.number().min(0).max(1).default(0.18),
  markerSfxEnabled: z.boolean().default(true),
  markerSfxVolume: z.number().min(0).max(1).default(0.28),
  transitionSfxEnabled: z.boolean().default(true),
  autoDuckingEnabled: z.boolean().optional(),
  customMusicDataUrl: z.string().optional(),
});
export type WhiteboardAudioConfig = z.infer<typeof WhiteboardAudioConfigSchema>;

export const WhiteboardProjectV2Schema = z.object({
  schemaVersion: z.literal(2).default(2),
  id: z.string().optional(),
  title: z.string().min(1),
  topic: z.string().default(''),
  creationMode: WhiteboardCreationModeEnum.default('IDEA'),
  aspectRatio: WhiteboardAspectRatioEnum.default('16:9'),
  resolution: ExportResolutionEnum.default('1080p'),
  fps: z.union([z.literal(30), z.literal(60)]).default(30),
  presenterName: z.string().default('HOT-M Studio'),
  style: WhiteboardStyleConfigSchema,
  audio: WhiteboardAudioConfigSchema,
  scenes: z.array(WhiteboardSceneV2Schema).min(1),
  totalDurationSeconds: z.number().min(2).default(8),
  updatedAt: z.string().optional(),
});
export type WhiteboardProjectV2 = z.infer<typeof WhiteboardProjectV2Schema>;

export function getExportPixelDimensions(
  resolution: ExportResolution,
  aspectRatio: WhiteboardAspectRatio
): { width: number; height: number } {
  const baseH = resolution === '4k' ? 2160 : resolution === '1080p' ? 1080 : 720;
  if (aspectRatio === '9:16') {
    const w = baseH;
    const h = Math.round((w * 16) / 9);
    return { width: w, height: h };
  }
  if (aspectRatio === '1:1') {
    return { width: baseH, height: baseH };
  }
  if (aspectRatio === '4:5') {
    const w = baseH;
    const h = Math.round((w * 5) / 4);
    return { width: w, height: h };
  }
  if (aspectRatio === '4:3') {
    const w = Math.round((baseH * 4) / 3);
    return { width: w, height: baseH };
  }
  if (aspectRatio === '21:9') {
    const w = Math.round((baseH * 21) / 9);
    return { width: w, height: baseH };
  }
  return { width: Math.round((baseH * 16) / 9), height: baseH };
}
