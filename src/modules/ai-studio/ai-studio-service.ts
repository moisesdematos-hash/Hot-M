import { SupabaseClient } from '@supabase/supabase-js';
import { LmsService } from '@/modules/lms/lms-service';
import {
  GenerateCourseBlueprintInput,
  PublishBlueprintInput,
  RenderAvatarVideoInput,
} from './schemas';

export interface AvatarPreset {
  id: string;
  name: string;
  role: string;
  style: string;
  voiceLabel: string;
  emoji: string;
  heygenAvatarId: string;
  didSourceUrl: string;
  description: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'angola-exec-male',
    name: 'Dr. Mateus',
    role: 'Instrutor Executivo',
    style: 'Formal e claro',
    voiceLabel: 'Português — Voz Masculina Firme',
    emoji: '👔',
    heygenAvatarId: 'default_exec_male',
    didSourceUrl: 'https://create-images-results.d-id.com/DefaultPresenters/Noelle_f/image.jpeg',
    description: 'Ideal para cursos de finanças, gestão, direito, BODIVA e negócios corporativos.',
  },
  {
    id: 'angola-mentor-female',
    name: 'Dra. Beatriz',
    role: 'Mentora de Negócios & Marketing',
    style: 'Dinâmico e persuasivo',
    voiceLabel: 'Português — Voz Feminina Envolvente',
    emoji: '💼',
    heygenAvatarId: 'default_mentor_female',
    didSourceUrl: 'https://create-images-results.d-id.com/DefaultPresenters/Amy_f/image.jpeg',
    description: 'Perfeita para vendas digitais, marketing, tráfego pago, e-commerce e desenvolvimento pessoal.',
  },
  {
    id: 'tech-specialist',
    name: 'Eng. Wilson',
    role: 'Especialista em Tecnologia & IA',
    style: 'Didático e prático',
    voiceLabel: 'Português — Voz Masculina Moderna',
    emoji: '💻',
    heygenAvatarId: 'default_tech_male',
    didSourceUrl: 'https://create-images-results.d-id.com/DefaultPresenters/Eric_m/image.jpeg',
    description: 'Focado em programação, inteligência artificial, automações e ferramentas SaaS.',
  },
  {
    id: 'finance-advisor',
    name: 'Prof. Afonso',
    role: 'Educador & Consultor',
    style: 'Acolhedor e estruturado',
    voiceLabel: 'Português — Voz Didática Calma',
    emoji: '🎓',
    heygenAvatarId: 'default_professor_male',
    didSourceUrl: 'https://create-images-results.d-id.com/DefaultPresenters/Daniel_m/image.jpeg',
    description: 'Excelente para cursos acadêmicos, idiomas, preparatórios e formações técnicas.',
  },
];

export interface GeneratedLesson {
  title: string;
  durationMinutes: number;
  avatarScript: string;
  keyTakeaways: string[];
  videoUrl: string;
}

export interface GeneratedModule {
  title: string;
  lessons: GeneratedLesson[];
}

export interface CourseBlueprint {
  courseTitle: string;
  courseDescription: string;
  avatarPresetId: string;
  avatarName: string;
  generatedBy: 'GROQ_AI' | 'HOTM_TEMPLATE_ENGINE';
  modules: GeneratedModule[];
}

export interface RenderAvatarResult {
  status: 'READY' | 'PROCESSING' | 'NOT_CONFIGURED';
  provider: 'EXTERNAL_URL' | 'HEYGEN' | 'DID';
  videoUrl?: string;
  jobId?: string;
  message: string;
}

export interface AiStudioProviderStatus {
  groqConfigured: boolean;
  heygenConfigured: boolean;
  didConfigured: boolean;
  externalVideoSupported: boolean;
}

export class AiStudioService {
  private groqApiKey?: string;
  private groqModel: string;
  private heygenApiKey?: string;
  private didApiKey?: string;

  constructor(config?: {
    groqApiKey?: string;
    groqModel?: string;
    heygenApiKey?: string;
    didApiKey?: string;
  }) {
    this.groqApiKey = config?.groqApiKey ?? process.env.GROQ_API_KEY;
    this.groqModel = config?.groqModel ?? process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile';
    this.heygenApiKey = config?.heygenApiKey ?? process.env.HEYGEN_API_KEY;
    this.didApiKey = config?.didApiKey ?? process.env.DID_API_KEY;
  }

  getProviderStatus(): AiStudioProviderStatus {
    return {
      groqConfigured: Boolean(this.groqApiKey && this.groqApiKey.trim().length > 0),
      heygenConfigured: Boolean(this.heygenApiKey && this.heygenApiKey.trim().length > 0),
      didConfigured: Boolean(this.didApiKey && this.didApiKey.trim().length > 0),
      externalVideoSupported: true,
    };
  }

  getAvatarPreset(avatarPresetId: string): AvatarPreset {
    return AVATAR_PRESETS.find((a) => a.id === avatarPresetId) ?? AVATAR_PRESETS[0]!;
  }

  /**
   * Generates a complete course curriculum with avatar-ready teleprompter scripts.
   * Uses Groq LLM when GROQ_API_KEY is available, with a deterministic high-quality
   * fallback engine so creators can always build courses immediately.
   */
  async generateCourseBlueprint(input: GenerateCourseBlueprintInput): Promise<CourseBlueprint> {
    const avatar = this.getAvatarPreset(input.avatarPresetId);

    if (this.groqApiKey) {
      try {
        const aiBlueprint = await this.callGroqForBlueprint(input, avatar);
        if (aiBlueprint) {
          return aiBlueprint;
        }
      } catch {
        // Fallback gracefully to structured template generator if Groq request fails
      }
    }

    return this.buildFallbackBlueprint(input, avatar);
  }

  private async callGroqForBlueprint(
    input: GenerateCourseBlueprintInput,
    avatar: AvatarPreset
  ): Promise<CourseBlueprint | null> {
    const systemPrompt = `Você é um arquiteto instrucional sênior da plataforma HOT-M (Angola).
Crie a estrutura completa de um curso online apresentado pelo instrutor virtual "${avatar.name}" (${avatar.role}).
Responda EXCLUSIVAMENTE com um JSON válido (sem markdown, sem comentários) seguindo exatamente o formato:
{
  "courseTitle": "string",
  "courseDescription": "string",
  "modules": [
    {
      "title": "Módulo 1: ...",
      "lessons": [
        {
          "title": "Aula 1.1: ...",
          "durationMinutes": 6,
          "avatarScript": "Texto completo falado pelo avatar em primeira pessoa, pronto para leitura em teleprompter (120 a 220 palavras), natural em português.",
          "keyTakeaways": ["Ponto 1", "Ponto 2", "Ponto 3"]
        }
      ]
    }
  ]
}`;

    const userPrompt = `Tema do curso: ${input.topic}
Público-alvo: ${input.targetAudience}
Tom de voz: ${input.tone}
Quantidade de módulos: ${input.modulesCount}
Aulas por módulo: ${input.lessonsPerModule}
Instrutor Virtual (Avatar): ${avatar.name} — ${avatar.role}`;

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.groqApiKey}`,
      },
      body: JSON.stringify({
        model: this.groqModel,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return null;
    }

    const parsed = JSON.parse(content) as {
      courseTitle?: string;
      courseDescription?: string;
      modules?: Array<{
        title?: string;
        lessons?: Array<{
          title?: string;
          durationMinutes?: number;
          avatarScript?: string;
          keyTakeaways?: string[];
        }>;
      }>;
    };

    if (!parsed.modules || !Array.isArray(parsed.modules) || parsed.modules.length === 0) {
      return null;
    }

    return {
      courseTitle: parsed.courseTitle || `Formação Completa: ${input.topic}`,
      courseDescription:
        parsed.courseDescription ||
        `Curso estruturado sobre ${input.topic}, apresentado por ${avatar.name} especialmente para ${input.targetAudience}.`,
      avatarPresetId: avatar.id,
      avatarName: avatar.name,
      generatedBy: 'GROQ_AI',
      modules: parsed.modules.map((mod, modIdx) => ({
        title: mod.title || `Módulo ${modIdx + 1}`,
        lessons: (mod.lessons || []).map((lesson, lesIdx) => ({
          title: lesson.title || `Aula ${modIdx + 1}.${lesIdx + 1}`,
          durationMinutes: lesson.durationMinutes || 6,
          avatarScript:
            lesson.avatarScript ||
            `Olá! Eu sou ${avatar.name}. Nesta aula vamos dominar os pontos essenciais sobre ${input.topic}.`,
          keyTakeaways: Array.isArray(lesson.keyTakeaways) ? lesson.keyTakeaways : [],
          videoUrl: '',
        })),
      })),
    };
  }

  private buildFallbackBlueprint(
    input: GenerateCourseBlueprintInput,
    avatar: AvatarPreset
  ): CourseBlueprint {
    const stageTitles = [
      'Fundamentos e Visão Estratégica',
      'Estruturação Prática Passo a Passo',
      'Execução Avançada e Otimização',
      'Escala, Monetização e Resultados',
      'Estudos de Caso e Plano de Ação',
      'Ferramentas, Automação e Produtividade',
      'Gestão de Riscos e Consistência',
      'Consolidação e Próximos Passos',
    ];

    const modules: GeneratedModule[] = [];

    for (let m = 0; m < input.modulesCount; m++) {
      const stageName = stageTitles[m] || `Aprofundamento ${m + 1}`;
      const lessons: GeneratedLesson[] = [];

      for (let l = 0; l < input.lessonsPerModule; l++) {
        const lessonNumber = `${m + 1}.${l + 1}`;
        const lessonFocus =
          l === 0
            ? `Introdução e Mapa de ${stageName}`
            : l === input.lessonsPerModule - 1
            ? `Exercício Prático e Checklist de ${stageName}`
            : `Aplicação Prática ${l} em ${input.topic}`;

        lessons.push({
          title: `Aula ${lessonNumber} — ${lessonFocus}`,
          durationMinutes: 5 + (l % 3) * 2,
          avatarScript: `Olá! Seja muito bem-vindo à Aula ${lessonNumber}. Eu sou ${avatar.name}, seu ${avatar.role} oficial aqui na HOT-M. Hoje vamos trabalhar em "${lessonFocus}", focado em ${input.topic} para ${input.targetAudience}. Primeiro, vamos alinhar o objetivo principal desta etapa para que você evite os erros mais comuns do mercado. Em seguida, aplique o passo a passo que está resumido logo abaixo desta aula e prepare o seu plano de execução antes de avançar para a próxima aula. Vamos começar!`,
          keyTakeaways: [
            `Compreender os pilares essenciais de ${lessonFocus}`,
            `Aplicar o método de ${input.topic} na realidade prática`,
            `Concluir o exercício rápido antes de avançar de módulo`,
          ],
          videoUrl: '',
        });
      }

      modules.push({
        title: `Módulo ${m + 1}: ${stageName} em ${input.topic}`,
        lessons,
      });
    }

    return {
      courseTitle: `Formação Prática: ${input.topic}`,
      courseDescription: `Curso completo sobre ${input.topic}, desenhado para ${input.targetAudience} e apresentado pelo instrutor virtual ${avatar.name} (${avatar.role}).`,
      avatarPresetId: avatar.id,
      avatarName: avatar.name,
      generatedBy: 'HOTM_TEMPLATE_ENGINE',
      modules,
    };
  }

  /**
   * Handles Hybrid Avatar Video production:
   * - EXTERNAL_URL: validates and binds an externally rendered avatar video (HeyGen/Synthesia/Higgsfield/YouTube/Vimeo/MP4).
   * - HEYGEN: dispatches a video render job via HeyGen API v2 if HEYGEN_API_KEY is configured.
   * - DID: dispatches a talking-avatar render job via D-ID API if DID_API_KEY is configured.
   */
  async renderAvatarVideo(input: RenderAvatarVideoInput): Promise<RenderAvatarResult> {
    const avatar = this.getAvatarPreset(input.avatarPresetId);

    if (input.provider === 'EXTERNAL_URL') {
      if (!input.externalVideoUrl) {
        throw new Error('Informe a URL do vídeo externo gerado para o avatar.');
      }

      return {
        status: 'READY',
        provider: 'EXTERNAL_URL',
        videoUrl: input.externalVideoUrl,
        message: 'Vídeo externo de avatar validado e pronto para publicação no LMS.',
      };
    }

    if (input.provider === 'HEYGEN') {
      if (!this.heygenApiKey) {
        return {
          status: 'NOT_CONFIGURED',
          provider: 'HEYGEN',
          message:
            'Chave HEYGEN_API_KEY não configurada na Vercel. Você pode adicionar HEYGEN_API_KEY nas variáveis de ambiente ou copiar o roteiro e colar o link do vídeo pronto na opção Vídeo Externo.',
        };
      }

      const response = await fetch('https://api.heygen.com/v2/video/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.heygenApiKey,
        },
        body: JSON.stringify({
          title: input.lessonTitle || 'Aula HOT-M AI Studio',
          video_inputs: [
            {
              character: {
                type: 'avatar',
                avatar_id: avatar.heygenAvatarId,
                avatar_style: 'normal',
              },
              voice: {
                type: 'text',
                input_text: input.script,
              },
            },
          ],
          dimension: { width: 1280, height: 720 },
        }),
      });

      const data = (await response.json()) as {
        data?: { video_id?: string };
        error?: { message?: string };
      };

      if (!response.ok || !data.data?.video_id) {
        throw new Error(data.error?.message || `HeyGen API retornou erro HTTP ${response.status}`);
      }

      return {
        status: 'PROCESSING',
        provider: 'HEYGEN',
        jobId: data.data.video_id,
        message: `Renderização iniciada na HeyGen (ID: ${data.data.video_id}). Assim que concluir, cole a URL final na aula.`,
      };
    }

    // D-ID Provider
    if (!this.didApiKey) {
      return {
        status: 'NOT_CONFIGURED',
        provider: 'DID',
        message:
          'Chave DID_API_KEY não configurada na Vercel. Adicione DID_API_KEY nas variáveis de ambiente ou use a opção Vídeo Externo com o link do vídeo já renderizado.',
      };
    }

    const response = await fetch('https://api.d-id.com/talks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${this.didApiKey}`,
      },
      body: JSON.stringify({
        source_url: avatar.didSourceUrl,
        script: {
          type: 'text',
          input: input.script,
          provider: {
            type: 'microsoft',
            voice_id: 'pt-PT-DuarteNeural',
          },
        },
      }),
    });

    const data = (await response.json()) as { id?: string; description?: string };
    if (!response.ok || !data.id) {
      throw new Error(data.description || `D-ID API retornou erro HTTP ${response.status}`);
    }

    return {
      status: 'PROCESSING',
      provider: 'DID',
      jobId: data.id,
      message: `Renderização iniciada na D-ID (ID: ${data.id}). Assim que finalizar, associe o link MP4 na aula.`,
    };
  }

  /**
   * Publishes an AI Studio blueprint (modules, lessons, avatar scripts, and video URLs)
   * directly into the product's LMS curriculum.
   */
  async publishBlueprintToLms(
    client: SupabaseClient,
    creatorId: string,
    input: PublishBlueprintInput
  ): Promise<{ courseId: string; modulesCreated: number; lessonsCreated: number }> {
    const lmsService = new LmsService(client);

    const course = await lmsService.getOrCreateCourse(
      input.productId,
      creatorId,
      input.courseTitle,
      input.courseDescription
    );

    let modulesCreated = 0;
    let lessonsCreated = 0;

    for (let mIdx = 0; mIdx < input.modules.length; mIdx++) {
      const mod = input.modules[mIdx]!;
      const createdMod = await lmsService.createModule(input.productId, creatorId, {
        title: mod.title,
        orderIndex: mIdx,
      });
      modulesCreated++;

      for (let lIdx = 0; lIdx < mod.lessons.length; lIdx++) {
        const lesson = mod.lessons[lIdx]!;
        const hasVideo = Boolean(lesson.videoUrl && lesson.videoUrl.trim().length > 0);

        const takeawaysBlock =
          lesson.keyTakeaways.length > 0
            ? `\n\n📌 Pontos-Chave da Aula:\n${lesson.keyTakeaways.map((t) => `• ${t}`).join('\n')}`
            : '';

        const presenterHeader = input.avatarName
          ? `🎙️ Apresentação: ${input.avatarName} (Instrutor Virtual HOT-M)\n\n`
          : '';

        const formattedBody = `${presenterHeader}${lesson.avatarScript}${takeawaysBlock}`;

        await lmsService.createLesson(createdMod.id, creatorId, {
          title: lesson.title,
          contentType: hasVideo ? 'VIDEO' : 'TEXT',
          contentUrl: hasVideo ? lesson.videoUrl!.trim() : null,
          bodyText: formattedBody,
          orderIndex: lIdx,
        });
        lessonsCreated++;
      }
    }

    return {
      courseId: course.id,
      modulesCreated,
      lessonsCreated,
    };
  }
}
