import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export const BillingIntervalEnum = z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']);
export type BillingInterval = z.infer<typeof BillingIntervalEnum>;

export const createSubscriptionPlanSchema = z.object({
  name: z.string().min(3, 'Nome do plano obrigatório').max(120),
  billingInterval: BillingIntervalEnum,
  priceMajor: z.number().positive('Preço deve ser maior que zero'),
  currency: z.string().length(3).default('AOA'),
  trialDays: z.number().int().min(0).max(30).default(0),
});

export type CreateSubscriptionPlanInput = z.infer<typeof createSubscriptionPlanSchema>;

export interface SubscriptionPlanRecord {
  id: string;
  productId: string;
  creatorId: string;
  name: string;
  billingInterval: BillingInterval;
  priceMinor: string;
  priceFormatted: string;
  currency: string;
  trialDays: number;
  isActive: boolean;
  createdAt: string;
}

export interface SubscriptionRecord {
  id: string;
  planId: string;
  productId: string;
  subscriberId: string;
  status: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
}

export class SubscriptionService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  static getIntervalDays(interval: BillingInterval): number {
    switch (interval) {
      case 'MONTHLY':
        return 30;
      case 'QUARTERLY':
        return 90;
      case 'ANNUAL':
        return 365;
    }
  }

  async listProductPlans(productId: string): Promise<SubscriptionPlanRecord[]> {
    const { data, error } = await this.client
      .from('subscription_plans')
      .select('*')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Erro ao listar planos de assinatura: ${error.message}`);
    }

    return (data || []).map((p) => {
      const major = Number(p.price_minor) / 100;
      const currency = p.currency || 'AOA';
      return {
        id: p.id,
        productId: p.product_id,
        creatorId: p.creator_id,
        name: p.name,
        billingInterval: p.billing_interval,
        priceMinor: String(p.price_minor),
        priceFormatted: `${major.toLocaleString('pt-AO')} ${currency === 'AOA' ? 'Kz' : currency}`,
        currency,
        trialDays: p.trial_days,
        isActive: p.is_active,
        createdAt: p.created_at,
      };
    });
  }

  async createPlan(
    creatorId: string,
    productId: string,
    input: CreateSubscriptionPlanInput
  ): Promise<SubscriptionPlanRecord> {
    const { data: product } = await this.client
      .from('products')
      .select('id, creator_id')
      .eq('id', productId)
      .maybeSingle();

    if (!product) {
      throw new Error('Produto não encontrado');
    }
    if (product.creator_id !== creatorId) {
      throw new Error('FORBIDDEN: Apenas o produtor pode criar planos de assinatura');
    }

    const priceMinor = Math.round(input.priceMajor * 100);

    const { data, error } = await this.client
      .from('subscription_plans')
      .insert({
        product_id: productId,
        creator_id: creatorId,
        name: input.name.trim(),
        billing_interval: input.billingInterval,
        price_minor: priceMinor,
        currency: input.currency,
        trial_days: input.trialDays,
        is_active: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao criar plano recorrente: ${error?.message || 'Erro desconhecido'}`);
    }

    const major = Number(data.price_minor) / 100;
    return {
      id: data.id,
      productId: data.product_id,
      creatorId: data.creator_id,
      name: data.name,
      billingInterval: data.billing_interval,
      priceMinor: String(data.price_minor),
      priceFormatted: `${major.toLocaleString('pt-AO')} ${data.currency === 'AOA' ? 'Kz' : data.currency}`,
      currency: data.currency,
      trialDays: data.trial_days,
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  }

  async subscribe(subscriberId: string, planId: string): Promise<SubscriptionRecord> {
    const { data: plan, error: planErr } = await this.client
      .from('subscription_plans')
      .select('*')
      .eq('id', planId)
      .eq('is_active', true)
      .maybeSingle();

    if (planErr || !plan) {
      throw new Error('Plano de assinatura não encontrado ou inativo.');
    }

    const now = new Date();
    const durationDays =
      (plan.trial_days || 0) > 0
        ? plan.trial_days
        : SubscriptionService.getIntervalDays(plan.billing_interval as BillingInterval);
    const periodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const { data, error } = await this.client
      .from('subscriptions')
      .insert({
        plan_id: plan.id,
        product_id: plan.product_id,
        subscriber_id: subscriberId,
        status: 'ACTIVE',
        current_period_start: now.toISOString(),
        current_period_end: periodEnd.toISOString(),
        cancel_at_period_end: false,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Falha ao ativar assinatura: ${error?.message || 'Erro desconhecido'}`);
    }

    return {
      id: data.id,
      planId: data.plan_id,
      productId: data.product_id,
      subscriberId: data.subscriber_id,
      status: data.status,
      currentPeriodStart: data.current_period_start,
      currentPeriodEnd: data.current_period_end,
      cancelAtPeriodEnd: data.cancel_at_period_end,
    };
  }

  async cancelSubscription(subscriberId: string, subscriptionId: string): Promise<void> {
    const { error } = await this.client
      .from('subscriptions')
      .update({
        cancel_at_period_end: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId)
      .eq('subscriber_id', subscriberId);

    if (error) {
      throw new Error(`Falha ao agendar cancelamento: ${error.message}`);
    }
  }
}
