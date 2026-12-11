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
    const topicLower = input.topic.toLowerCase();

    // Roteiros pedagógicos distintos por etapa para garantir conteúdo único em cada aula
    const moduleTemplates: Array<{
      stage: string;
      lessons: Array<{
        titleFn: (t: string) => string;
        scriptFn: (t: string, aud: string, av: AvatarPreset) => string;
        takeawaysFn: (t: string) => string[];
        duration: number;
      }>;
    }> = [
      {
        stage: 'Fundamentos e Diagnóstico Estratégico',
        lessons: [
          {
            titleFn: (t) => `Panorama do Mercado e Oportunidades em ${t}`,
            scriptFn: (t, aud, av) =>
              `Olá! Eu sou ${av.name}, ${av.role}. Nesta primeira aula vamos mapear o cenário atual de ${t} e entender onde estão as maiores oportunidades reais para ${aud}. Antes de investir tempo ou dinheiro, você precisa enxergar o que separa os amadores dos profissionais que geram resultados consistentes. Pegue papel e caneta e anote os 3 indicadores de mercado que vamos acompanhar ao longo de todo o curso.`,
            takeawaysFn: (t) => [
              `Mapear as 3 maiores oportunidades atuais em ${t}`,
              'Identificar os erros iniciais que fazem iniciantes perderem tempo e capital',
              'Definir uma meta clara e mensurável para os próximos 30 dias',
            ],
            duration: 7,
          },
          {
            titleFn: (t) => `Os Pilares Essenciais que Sustentam ${t}`,
            scriptFn: (t, aud, av) =>
              `Bem-vindo de volta! Aqui é ${av.name}. Agora que você já conhece o panorama geral, vamos mergulhar nos 4 pilares técnicos de ${t}. Cada pilar funciona como a base de um edifício: se um falhar, o resultado trava. Vamos analisar cada componente em detalhes, adaptando os exemplos especificamente para o dia a dia de ${aud}.`,
            takeawaysFn: (t) => [
              `Dominar os 4 pilares fundamentais de ${t}`,
              'Alinhar expectativa, orçamento e rotina de execução semanal',
              'Montar o seu diagnóstico inicial de prontidão',
            ],
            duration: 9,
          },
          {
            titleFn: (t) => `Checklist de Preparação e Ferramentas de ${t}`,
            scriptFn: (t, _aud, av) =>
              `Para fechar o Módulo 1 com chave de ouro, eu (${av.name}) preparei a lista exata de ferramentas, contas e recursos que você precisa configurar hoje antes de passar à prática em ${t}. Não avance para o Módulo 2 sem completar cada item do checklist abaixo — ele garante que sua operação comece organizada desde o primeiro dia.`,
            takeawaysFn: (t) => [
              `Configurar o ambiente e as ferramentas indispensáveis para ${t}`,
              'Validar acessos, documentação e métricas de acompanhamento',
              'Concluir o exercício prático de diagnóstico do Módulo 1',
            ],
            duration: 6,
          },
        ],
      },
      {
        stage: 'Implementação Prática Passo a Passo',
        lessons: [
          {
            titleFn: (t) => `Arquitetura e Planeamento Prático em ${t}`,
            scriptFn: (t, aud, av) =>
              `Chegamos à parte prática! Eu sou ${av.name} e nesta aula vamos desenhar o seu plano de execução em ${t} do zero. Em vez de teoria solta, vamos construir juntos o fluxo completo passo a passo, pensado para a realidade de ${aud}, definindo exatamente o que fazer na primeira semana, na segunda e no primeiro mês.`,
            takeawaysFn: (t) => [
              `Desenhar o fluxo completo de implementação em ${t}`,
              'Priorizar as ações de maior retorno rápido (regra 80/20)',
              'Evitar gargalos operacionais comuns na primeira execução',
            ],
            duration: 11,
          },
          {
            titleFn: () => `Execução Guiada: Do Zero ao Primeiro Resultado`,
            scriptFn: (t, _aud, av) =>
              `Nesta aula mão na massa, eu (${av.name}) vou guiar você tela a tela na execução real de ${t}. Observe com atenção a ordem de cada configuração: pequenos ajustes feitos agora multiplicam a eficiência lá na frente. Pause o vídeo sempre que precisar e replique cada etapa no seu próprio projeto.`,
            takeawaysFn: (t) => [
              `Executar a primeira entrega completa em ${t}`,
              'Validar a qualidade técnica antes de apresentar ao mercado',
              'Registrar os primeiros dados reais para análise futura',
            ],
            duration: 14,
          },
          {
            titleFn: () => `Resolução de Problemas e Ajustes Finos`,
            scriptFn: (t, _aud, av) =>
              `Todo projeto real encontra obstáculos na primeira tentativa. Aqui é ${av.name}, e nesta aula listei os 5 problemas mais frequentes na implementação de ${t} e como corrigir cada um em menos de 15 minutos, mantendo a calma e o controle total do processo.`,
            takeawaysFn: (t) => [
              `Diagnosticar rapidamente falhas comuns em ${t}`,
              'Aplicar correções sem precisar recomeçar do zero',
              'Documentar lições aprendidas para acelerar ciclos futuros',
            ],
            duration: 8,
          },
        ],
      },
      {
        stage: 'Otimização, Escala e Monetização',
        lessons: [
          {
            titleFn: () => `Métricas, Análise de Dados e Decisões Inteligentes`,
            scriptFn: (t, _aud, av) =>
              `Quem não mede, não cresce! Eu sou ${av.name} e neste módulo avançado vamos transformar números em lucro dentro de ${t}. Você vai aprender quais são os 3 indicadores-chave (KPIs) que realmente importam, como ler os seus resultados semanalmente e quando dobrar a aposta ou cortar o que não funciona.`,
            takeawaysFn: (t) => [
              `Acompanhar os 3 KPIs críticos de desempenho em ${t}`,
              'Criar uma rotina semanal de revisão de 20 minutos',
              'Tomar decisões baseadas em dados reais e não em suposições',
            ],
            duration: 10,
          },
          {
            titleFn: () => `Estratégias de Escala e Multiplicação de Resultados`,
            scriptFn: (t, aud, av) =>
              `Agora que o seu processo de ${t} já funciona e está validado, chegou a hora de escalar! Eu (${av.name}) vou mostrar como ${aud} podem multiplicar resultados usando automação, parcerias estratégicas e padronização sem precisar trabalhar o dobro de horas.`,
            takeawaysFn: (t) => [
              `Identificar o momento exato de escalar em ${t}`,
              'Automatizar tarefas repetitivas para ganhar produtividade',
              'Estruturar processos replicáveis de crescimento contínuo',
            ],
            duration: 12,
          },
          {
            titleFn: () => `Estudo de Caso Real e Plano de Ação de 90 Dias`,
            scriptFn: (t, _aud, av) =>
              `Parabéns por chegar até aqui! Eu sou ${av.name} e nesta aula final vamos dissecar um estudo de caso completo de sucesso em ${t} e fechar o seu Plano de Ação para os próximos 90 dias. Ao concluir esta aula, lembre-se de marcar todas as aulas como concluídas para liberar o seu Certificado Oficial HOT-M!`,
            takeawaysFn: (t) => [
              `Replicar os fatores de sucesso do estudo de caso em ${t}`,
              'Fechar o cronograma de metas para os próximos 90 dias',
              'Emitir o Certificado Oficial de Conclusão na plataforma HOT-M',
            ],
            duration: 9,
          },
        ],
      },
    ];

    // Contexto extra específico para nichos populares em Angola
    const nicheNote = topicLower.includes('bodiva') || topicLower.includes('finanç')
      ? ' Inclui exemplos práticos com Bilhetes do Tesouro (BT), Obrigações do Tesouro (OT) e gestão em Kwanzas (AOA).'
      : topicLower.includes('tráfego') || topicLower.includes('multicaixa')
      ? ' Inclui exemplos de campanhas Meta/TikTok Ads direcionadas para checkout Multicaixa Express e ProxyPay em Angola.'
      : topicLower.includes('whatsapp') || topicLower.includes('automação') || topicLower.includes('ia')
      ? ' Inclui fluxos práticos de atendimento 24h no WhatsApp integrados com links de pagamento e recuperação automática.'
      : topicLower.includes('inglês') || topicLower.includes('ingles')
      ? ' Inclui vocabulário executivo, simulações de entrevista e modelos de e-mails profissionais em inglês.'
      : topicLower.includes('importação') || topicLower.includes('china')
      ? ' Inclui cálculo real de frete marítimo/aéreo, fornecedores verificados e custos de desalfandegamento em Luanda.'
      : '';

    const modules: GeneratedModule[] = [];

    for (let m = 0; m < input.modulesCount; m++) {
      const modTpl = moduleTemplates[m % moduleTemplates.length]!;
      const lessons: GeneratedLesson[] = [];

      for (let l = 0; l < input.lessonsPerModule; l++) {
        const lessonNumber = `${m + 1}.${l + 1}`;
        const lesTpl = modTpl.lessons[l % modTpl.lessons.length]!;
        const suffix = l >= modTpl.lessons.length ? ` — Parte ${l - modTpl.lessons.length + 2}` : '';

        lessons.push({
          title: `Aula ${lessonNumber} — ${lesTpl.titleFn(input.topic)}${suffix}`,
          durationMinutes: lesTpl.duration,
          avatarScript: `${lesTpl.scriptFn(input.topic, input.targetAudience, avatar)}${nicheNote}`,
          keyTakeaways: lesTpl.takeawaysFn(input.topic),
          videoUrl: '',
        });
      }

      modules.push({
        title: `Módulo ${m + 1}: ${modTpl.stage} — ${input.topic}`,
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
