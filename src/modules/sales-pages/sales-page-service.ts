import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { callGroqChatWithFailover, type GroqChatOptions } from '@/core/ai/groq-client';

export const faqItemSchema = z.object({
  question: z.string().min(3),
  answer: z.string().min(3),
});

export const upsertSalesPageSchema = z.object({
  headline: z.string().min(5, 'Headline obrigatória').max(220),
  subheadline: z.string().max(600).optional().nullable(),
  vslVideoUrl: z.string().url('URL de vídeo inválida').optional().or(z.literal('')).nullable(),
  ctaText: z.string().min(3).max(80).default('Garantir Meu Acesso Agora (Multicaixa)'),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ea580c'),
  guaranteeDays: z.number().int().min(0).max(90).default(7),
  benefits: z.array(z.string().min(2)).max(12).default([]),
  faq: z.array(faqItemSchema).max(10).default([]),
  isPublished: z.boolean().default(true),
});

export type UpsertSalesPageInput = z.infer<typeof upsertSalesPageSchema>;

export interface SalesPageConfig {
  id?: string;
  productId: string;
  headline: string;
  subheadline: string;
  vslVideoUrl: string;
  ctaText: string;
  accentColor: string;
  guaranteeDays: number;
  benefits: string[];
  faq: Array<{ question: string; answer: string }>;
  isPublished: boolean;
}

export class SalesPageService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  /**
   * Generates persuasive high-converting Portuguese (Angola) sales page copy.
   * Uses Groq LLM when GROQ_API_KEY is available, with an instant conversion-tested fallback.
   */
  static async generateAiSalesCopy(
    params: {
      title: string;
      description?: string | null;
      groqApiKey?: string;
      groqModel?: string;
    },
    options?: {
      executeLlm?: (options: GroqChatOptions) => Promise<{ content: string } | null>;
    }
  ): Promise<Omit<SalesPageConfig, 'productId' | 'id' | 'vslVideoUrl' | 'isPublished'>> {
    const apiKey = params.groqApiKey ?? process.env.GROQ_API_KEY;
    const model = params.groqModel ?? process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile';

    const llmOptions: GroqChatOptions = {
      apiKey,
      preferredModel: model,
      temperature: 0.7,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content:
            'Você é um copywriter especialista em infoprodutos para Angola (Multicaixa Express / HOT-M). Retorne APENAS JSON válido com: { "headline": string, "subheadline": string, "ctaText": string, "benefits": string[5], "faq": [{ "question": string, "answer": string }] (3 itens) }.',
        },
        {
          role: 'user',
          content: `Produto: ${params.title}\nDescrição: ${params.description || 'Produto digital prático e completo'}`,
        },
      ],
    };

    const parseCopyContent = (rawContent: string) => {
      try {
        const parsed = JSON.parse(rawContent) as Partial<SalesPageConfig>;
        if (parsed.headline && Array.isArray(parsed.benefits)) {
          return {
            headline: parsed.headline,
            subheadline:
              parsed.subheadline ||
              `Descubra o método completo de ${params.title} com acesso imediato após pagamento por Multicaixa Express.`,
            ctaText: parsed.ctaText || 'Quero Garantir Meu Acesso Agora',
            accentColor: '#ea580c',
            guaranteeDays: 7,
            benefits: parsed.benefits.slice(0, 6),
            faq: Array.isArray(parsed.faq) ? parsed.faq.slice(0, 5) : [],
          };
        }
      } catch {
        // Fallback below
      }
      return null;
    };

    if (options?.executeLlm) {
      // Caminho Gateway: executa independentemente de GROQ_API_KEY e NÃO absorve erros de segurança/autorização/internos
      const gatewayResult = await options.executeLlm(llmOptions);
      if (gatewayResult?.content) {
        const parsed = parseCopyContent(gatewayResult.content);
        if (parsed) return parsed;
      }
    } else if (apiKey) {
      try {
        const groqResult = await callGroqChatWithFailover(llmOptions);
        if (groqResult?.content) {
          const parsed = parseCopyContent(groqResult.content);
          if (parsed) return parsed;
        }
      } catch {
        // Fallback below (caminho legado)
      }
    }

    return {
      headline: `Domine ${params.title} Passo a Passo e Acelere Seus Resultados em Angola`,
      subheadline:
        params.description ||
        `O método prático e direto ao ponto para aplicar ${params.title} ainda hoje, com entrega automática na Área de Membros HOT-M.`,
      ctaText: 'Garantir Meu Acesso Agora (Multicaixa)',
      accentColor: '#ea580c',
      guaranteeDays: 7,
      benefits: [
        `Acesso imediato e vitalício a todo o conteúdo de ${params.title}`,
        'Pagamento 100% seguro via Multicaixa Express, ATM ou Homebanking',
        'Materiais práticos, checklists e atualizações incluídas sem custo extra',
        'Área de Membros exclusiva com suporte direto e comunidade de alunos',
        'Certificado oficial verificável HOT-M ao concluir 100% do conteúdo',
      ],
      faq: [
        {
          question: 'Como recebo o acesso após o pagamento?',
          answer:
            'Assim que efetuar o pagamento pela referência Multicaixa Express ou ATM, o sistema confirma em segundos e libera o acesso imediatamente na sua Biblioteca HOT-M e por e-mail.',
        },
        {
          question: 'Posso assistir pelo telemóvel?',
          answer:
            'Sim! A plataforma HOT-M funciona perfeitamente em qualquer smartphone Android, iPhone, tablet ou computador.',
        },
        {
          question: 'E se eu não gostar do conteúdo?',
          answer:
            'Você conta com garantia incondicional de 7 dias protegida diretamente pela plataforma HOT-M.',
        },
      ],
    };
  }

  async getCreatorSalesPage(productId: string, creatorId: string): Promise<SalesPageConfig> {
    const { data: product } = await this.client
      .from('products')
      .select('id, creator_id, title, description')
      .eq('id', productId)
      .maybeSingle();

    if (!product) throw new Error('Produto não encontrado');
    if (product.creator_id !== creatorId) {
      throw new Error('FORBIDDEN: Apenas o produtor pode editar a página de vendas.');
    }

    const { data: existing } = await this.client
      .from('product_sales_pages')
      .select('*')
      .eq('product_id', productId)
      .maybeSingle();

    if (existing) {
      return {
        id: existing.id,
        productId: existing.product_id,
        headline: existing.headline,
        subheadline: existing.subheadline || '',
        vslVideoUrl: existing.vsl_video_url || '',
        ctaText: existing.cta_text,
        accentColor: existing.accent_color,
        guaranteeDays: existing.guarantee_days,
        benefits: Array.isArray(existing.benefits) ? existing.benefits : [],
        faq: Array.isArray(existing.faq) ? existing.faq : [],
        isPublished: existing.is_published,
      };
    }

    const fallback = await SalesPageService.generateAiSalesCopy({
      title: product.title,
      description: product.description,
      groqApiKey: '',
    });

    return {
      productId,
      vslVideoUrl: '',
      isPublished: true,
      ...fallback,
    };
  }

  async upsertSalesPage(
    productId: string,
    creatorId: string,
    input: UpsertSalesPageInput
  ): Promise<SalesPageConfig> {
    const { data: product } = await this.client
      .from('products')
      .select('id, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product) throw new Error('Produto não encontrado');
    if (product.creator_id !== creatorId) {
      throw new Error('FORBIDDEN: Apenas o produtor pode editar a página de vendas.');
    }

    const { data, error } = await this.client
      .from('product_sales_pages')
      .upsert(
        {
          product_id: productId,
          creator_id: creatorId,
          headline: input.headline.trim(),
          subheadline: input.subheadline?.trim() || null,
          vsl_video_url: input.vslVideoUrl?.trim() || null,
          cta_text: input.ctaText.trim(),
          accent_color: input.accentColor,
          guarantee_days: input.guaranteeDays,
          benefits: input.benefits,
          faq: input.faq,
          is_published: input.isPublished,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'product_id' }
      )
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao salvar página de vendas: ${error?.message || 'Erro desconhecido'}`);
    }

    return {
      id: data.id,
      productId: data.product_id,
      headline: data.headline,
      subheadline: data.subheadline || '',
      vslVideoUrl: data.vsl_video_url || '',
      ctaText: data.cta_text,
      accentColor: data.accent_color,
      guaranteeDays: data.guarantee_days,
      benefits: Array.isArray(data.benefits) ? data.benefits : [],
      faq: Array.isArray(data.faq) ? data.faq : [],
      isPublished: data.is_published,
    };
  }
}
