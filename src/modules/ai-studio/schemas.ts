import { z } from 'zod';

export const AvatarProviderEnum = z.enum(['EXTERNAL_URL', 'HEYGEN', 'DID']);
export type AvatarProvider = z.infer<typeof AvatarProviderEnum>;

export const generateCourseBlueprintSchema = z.object({
  topic: z.string().min(3, 'Informe o tema do curso (mínimo 3 caracteres)').max(200),
  targetAudience: z.string().min(2).max(200).default('Empreendedores e profissionais em Angola'),
  modulesCount: z.number().int().min(1).max(20).default(3),
  lessonsPerModule: z.number().int().min(1).max(12).default(3),
  tone: z.enum(['PROFISSIONAL', 'DINAMICO', 'DIDATICO', 'EXECUTIVO']).default('PROFISSIONAL'),
  avatarPresetId: z.string().default('angola-exec-male'),
});

export type GenerateCourseBlueprintInput = z.infer<typeof generateCourseBlueprintSchema>;

export const renderAvatarVideoSchema = z.object({
  script: z.string().min(10, 'O roteiro deve ter pelo menos 10 caracteres').max(5000),
  avatarPresetId: z.string().default('angola-exec-male'),
  provider: AvatarProviderEnum,
  externalVideoUrl: z.string().url('URL de vídeo inválida').optional(),
  lessonTitle: z.string().max(160).optional(),
});

export type RenderAvatarVideoInput = z.infer<typeof renderAvatarVideoSchema>;

export const blueprintLessonSchema = z.object({
  title: z.string().min(2).max(160),
  durationMinutes: z.number().int().min(1).max(120).default(5),
  avatarScript: z.string().min(5),
  keyTakeaways: z.array(z.string()).default([]),
  videoUrl: z.string().url().optional().or(z.literal('')),
});

export const blueprintModuleSchema = z.object({
  title: z.string().min(2).max(160),
  lessons: z.array(blueprintLessonSchema).min(1),
});

export const publishBlueprintSchema = z.object({
  productId: z.string().uuid('ID do produto inválido'),
  courseTitle: z.string().min(2).max(200).optional(),
  courseDescription: z.string().max(2000).optional(),
  avatarName: z.string().max(100).optional(),
  modules: z.array(blueprintModuleSchema).min(1, 'Adicione pelo menos 1 módulo'),
});

export type PublishBlueprintInput = z.infer<typeof publishBlueprintSchema>;
