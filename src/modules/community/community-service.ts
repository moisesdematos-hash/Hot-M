import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(5, 'Escreva pelo menos 5 caracteres').max(1500),
});

export const createLessonCommentSchema = z.object({
  content: z.string().min(2, 'Escreva uma dúvida ou comentário').max(2000),
});

export interface ProductReviewRecord {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface LessonCommentRecord {
  id: string;
  lessonId: string;
  userId: string;
  authorName: string;
  isCreatorReply: boolean;
  content: string;
  createdAt: string;
}

export class CommunityService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async listProductReviews(productId: string): Promise<{
    reviews: ProductReviewRecord[];
    averageRating: number;
    totalCount: number;
  }> {
    const { data, error } = await this.client
      .from('product_reviews')
      .select('*')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Erro ao carregar avaliações: ${error.message}`);
    }

    const reviews: ProductReviewRecord[] = (data || []).map((r) => ({
      id: r.id,
      productId: r.product_id,
      userId: r.user_id,
      authorName: r.author_name,
      rating: r.rating,
      comment: r.comment,
      isVerifiedPurchase: r.is_verified_purchase,
      createdAt: r.created_at,
    }));

    const totalCount = reviews.length;
    const averageRating =
      totalCount > 0
        ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / totalCount) * 10) / 10
        : 5.0;

    return { reviews, averageRating, totalCount };
  }

  async submitVerifiedReview(
    userId: string,
    productId: string,
    input: { rating: number; comment: string }
  ): Promise<ProductReviewRecord> {
    // Verify active entitlement (verified buyer)
    const { data: entitlement } = await this.client
      .from('entitlements')
      .select('id')
      .eq('buyer_id', userId)
      .eq('product_id', productId)
      .eq('is_active', true)
      .maybeSingle();

    if (!entitlement) {
      throw new Error('FORBIDDEN: Apenas compradores verificados podem avaliar este produto.');
    }

    const { data: profile } = await this.client
      .from('user_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle();

    const { data, error } = await this.client
      .from('product_reviews')
      .upsert(
        {
          product_id: productId,
          user_id: userId,
          author_name: profile?.full_name || 'Comprador Verificado',
          rating: input.rating,
          comment: input.comment.trim(),
          is_verified_purchase: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'product_id,user_id' }
      )
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao salvar avaliação: ${error?.message || 'Erro desconhecido'}`);
    }

    return {
      id: data.id,
      productId: data.product_id,
      userId: data.user_id,
      authorName: data.author_name,
      rating: data.rating,
      comment: data.comment,
      isVerifiedPurchase: data.is_verified_purchase,
      createdAt: data.created_at,
    };
  }

  async listLessonComments(lessonId: string): Promise<LessonCommentRecord[]> {
    const { data, error } = await this.client
      .from('lesson_comments')
      .select('*')
      .eq('lesson_id', lessonId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Erro ao carregar comentários: ${error.message}`);
    }

    return (data || []).map((c) => ({
      id: c.id,
      lessonId: c.lesson_id,
      userId: c.user_id,
      authorName: c.author_name,
      isCreatorReply: c.is_creator_reply,
      content: c.content,
      createdAt: c.created_at,
    }));
  }

  async postLessonComment(
    userId: string,
    lessonId: string,
    content: string
  ): Promise<LessonCommentRecord> {
    // Check if user is the course creator
    const { data: lesson } = await this.client
      .from('lessons')
      .select('id, modules(courses(products(creator_id)))')
      .eq('id', lessonId)
      .maybeSingle();

    const modRel = lesson?.modules as unknown as {
      courses?: { products?: { creator_id?: string } };
    } | null;
    const isCreatorReply = modRel?.courses?.products?.creator_id === userId;

    const { data: profile } = await this.client
      .from('user_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle();

    const { data, error } = await this.client
      .from('lesson_comments')
      .insert({
        lesson_id: lessonId,
        user_id: userId,
        author_name: profile?.full_name || 'Aluno HOT-M',
        is_creator_reply: isCreatorReply,
        content: content.trim(),
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao publicar comentário: ${error?.message || 'Erro desconhecido'}`);
    }

    return {
      id: data.id,
      lessonId: data.lesson_id,
      userId: data.user_id,
      authorName: data.author_name,
      isCreatorReply: data.is_creator_reply,
      content: data.content,
      createdAt: data.created_at,
    };
  }
}
