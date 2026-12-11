import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export const createCouponSchema = z.object({
  code: z
    .string()
    .min(3, 'Código deve ter pelo menos 3 caracteres')
    .max(32, 'Código deve ter no máximo 32 caracteres')
    .transform((v) => v.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number().positive('O valor do desconto deve ser maior que zero'),
  currency: z.string().length(3).default('AOA'),
  maxUses: z.number().int().positive().nullable().optional(),
  validUntil: z.string().nullable().optional(),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;

export interface CouponRecord {
  id: string;
  productId: string | null;
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  currency: string | null;
  maxUses: number | null;
  timesUsed: number;
  validFrom: string;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
}

export class CouponService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private async assertOwnership(productId: string, creatorId: string): Promise<void> {
    const { data: product } = await this.client
      .from('products')
      .select('id, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product) {
      throw new Error('Produto não encontrado');
    }
    if (product.creator_id !== creatorId) {
      throw new Error('FORBIDDEN: Você não tem permissão para gerir cupons deste produto');
    }
  }

  async listProductCoupons(productId: string, creatorId: string): Promise<CouponRecord[]> {
    await this.assertOwnership(productId, creatorId);

    const { data, error } = await this.client
      .from('coupons')
      .select('*')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Falha ao listar cupons: ${error.message}`);
    }

    return (data || []).map((row) => ({
      id: row.id,
      productId: row.product_id,
      code: row.code,
      discountType: row.discount_type,
      discountValue: Number(row.discount_value),
      currency: row.currency,
      maxUses: row.max_uses,
      timesUsed: row.times_used,
      validFrom: row.valid_from,
      validUntil: row.valid_until,
      isActive: row.is_active,
      createdAt: row.created_at,
    }));
  }

  async createCoupon(
    productId: string,
    creatorId: string,
    input: CreateCouponInput
  ): Promise<CouponRecord> {
    await this.assertOwnership(productId, creatorId);

    if (input.code.length < 3) {
      throw new Error('Código do cupom inválido após sanitização.');
    }

    if (input.discountType === 'PERCENTAGE' && (input.discountValue < 1 || input.discountValue > 95)) {
      throw new Error('Desconto percentual deve estar entre 1% e 95%.');
    }

    // For FIXED_AMOUNT, convert major units (e.g., 2500 Kz) into minor units (250000)
    const storedValue =
      input.discountType === 'PERCENTAGE'
        ? Math.round(input.discountValue)
        : Math.round(input.discountValue * 100);

    const { data, error } = await this.client
      .from('coupons')
      .insert({
        product_id: productId,
        code: input.code,
        discount_type: input.discountType,
        discount_value: storedValue,
        currency: input.discountType === 'FIXED_AMOUNT' ? input.currency : null,
        max_uses: input.maxUses ?? null,
        valid_until: input.validUntil || null,
        is_active: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      if (error?.message?.includes('duplicate key') || error?.code === '23505') {
        throw new Error(`O código "${input.code}" já está em uso. Escolha outro código.`);
      }
      throw new Error(`Falha ao criar cupom: ${error?.message || 'Erro desconhecido'}`);
    }

    return {
      id: data.id,
      productId: data.product_id,
      code: data.code,
      discountType: data.discount_type,
      discountValue: Number(data.discount_value),
      currency: data.currency,
      maxUses: data.max_uses,
      timesUsed: data.times_used,
      validFrom: data.valid_from,
      validUntil: data.valid_until,
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  }

  async toggleCoupon(productId: string, creatorId: string, couponId: string, isActive: boolean): Promise<void> {
    await this.assertOwnership(productId, creatorId);

    const { error } = await this.client
      .from('coupons')
      .update({ is_active: isActive })
      .eq('id', couponId)
      .eq('product_id', productId);

    if (error) {
      throw new Error(`Falha ao atualizar cupom: ${error.message}`);
    }
  }

  async deleteCoupon(productId: string, creatorId: string, couponId: string): Promise<void> {
    await this.assertOwnership(productId, creatorId);

    const { error } = await this.client
      .from('coupons')
      .delete()
      .eq('id', couponId)
      .eq('product_id', productId);

    if (error) {
      throw new Error(`Falha ao remover cupom: ${error.message}`);
    }
  }
}
