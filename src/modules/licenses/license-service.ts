import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export type LicenseStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'EXPIRED';

export interface ActivatedInstance {
  instanceId: string;
  domain?: string | null;
  activatedAt: string;
}

export interface SaasLicenseRecord {
  id: string;
  licenseKey: string;
  productId: string;
  productTitle?: string;
  creatorId: string;
  buyerId: string | null;
  buyerEmail: string | null;
  orderId: string | null;
  planName: string;
  status: LicenseStatus;
  maxActivations: number;
  activationCount: number;
  activatedDomains: ActivatedInstance[];
  expiresAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
}

export interface VerifyLicenseResult {
  valid: boolean;
  status: LicenseStatus | 'NOT_FOUND';
  licenseKey: string;
  productId?: string;
  productTitle?: string;
  planName?: string;
  buyerEmail?: string | null;
  expiresAt?: string | null;
  activationCount?: number;
  maxActivations?: number;
  activated?: boolean;
  reason?: string;
}

const LICENSE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AUTO_LICENSE_PRODUCT_TYPES = new Set(['SAAS', 'WEBSITE', 'AI_AGENT', 'SUBSCRIPTION']);

export function generateHotmLicenseKey(): string {
  const segment = () => {
    const bytes = crypto.randomBytes(4);
    let out = '';
    for (let i = 0; i < 4; i += 1) {
      const byte = bytes[i] ?? 0;
      out += LICENSE_ALPHABET[byte % LICENSE_ALPHABET.length] ?? 'A';
    }
    return out;
  };
  return `HOTM-${segment()}-${segment()}-${segment()}`;
}

function mapRow(row: Record<string, unknown>): SaasLicenseRecord {
  const prod = row.products as { title?: string } | null | undefined;
  const rawDomains = Array.isArray(row.activated_domains)
    ? (row.activated_domains as ActivatedInstance[])
    : [];

  return {
    id: String(row.id),
    licenseKey: String(row.license_key),
    productId: String(row.product_id),
    productTitle: prod?.title,
    creatorId: String(row.creator_id),
    buyerId: (row.buyer_id as string | null) ?? null,
    buyerEmail: (row.buyer_email as string | null) ?? null,
    orderId: (row.order_id as string | null) ?? null,
    planName: String(row.plan_name || 'Licença Padrão'),
    status: String(row.status || 'ACTIVE') as LicenseStatus,
    maxActivations: Number(row.max_activations ?? 1),
    activationCount: Number(row.activation_count ?? 0),
    activatedDomains: rawDomains,
    expiresAt: (row.expires_at as string | null) ?? null,
    revokedAt: (row.revoked_at as string | null) ?? null,
    revokeReason: (row.revoke_reason as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export class LicenseService {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  /**
   * Emite automaticamente uma chave HOTM-XXXX-XXXX-XXXX para pedidos pagos
   * de produtos SaaS, Website, Agente IA ou Assinatura. Totalmente idempotente.
   */
  async issueLicenseForOrder(params: {
    productId: string;
    buyerId: string;
    orderId: string;
  }): Promise<SaasLicenseRecord | null> {
    const { data: product } = await this.client
      .from('products')
      .select('id, creator_id, title, product_type')
      .eq('id', params.productId)
      .maybeSingle();

    if (!product) return null;
    if (!AUTO_LICENSE_PRODUCT_TYPES.has(String(product.product_type || ''))) {
      return null;
    }

    // Idempotência: se já existe licença para (order_id, product_id), retorna a existente
    const { data: existing } = await this.client
      .from('saas_licenses')
      .select('*')
      .eq('order_id', params.orderId)
      .eq('product_id', params.productId)
      .maybeSingle();

    if (existing) {
      return mapRow(existing as Record<string, unknown>);
    }

    const { data: buyer } = await this.client
      .from('user_profiles')
      .select('email')
      .eq('id', params.buyerId)
      .maybeSingle();

    const licenseKey = generateHotmLicenseKey();
    const { data: inserted, error } = await this.client
      .from('saas_licenses')
      .insert({
        license_key: licenseKey,
        product_id: params.productId,
        creator_id: product.creator_id,
        buyer_id: params.buyerId,
        buyer_email: buyer?.email ?? null,
        order_id: params.orderId,
        plan_name: `Licença ${product.title || 'SaaS'}`,
        status: 'ACTIVE',
        max_activations: 3,
      })
      .select('*')
      .single();

    if (error) {
      // Corrida concorrente na unique constraint (order_id, product_id)
      const { data: retry } = await this.client
        .from('saas_licenses')
        .select('*')
        .eq('order_id', params.orderId)
        .eq('product_id', params.productId)
        .maybeSingle();
      return retry ? mapRow(retry as Record<string, unknown>) : null;
    }

    return mapRow(inserted as Record<string, unknown>);
  }

  /**
   * Revoga todas as licenças emitidas para uma encomenda reembolsada.
   */
  async revokeLicensesForOrder(orderId: string, reason: string): Promise<void> {
    await this.client
      .from('saas_licenses')
      .update({
        status: 'REVOKED',
        revoked_at: new Date().toISOString(),
        revoke_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('order_id', orderId)
      .in('status', ['ACTIVE', 'SUSPENDED']);
  }

  /**
   * Emite uma licença manual (VIP, White-Label, demonstração ou venda assistida).
   */
  async createManualLicense(params: {
    productId: string;
    creatorId: string;
    buyerEmail?: string | null;
    planName?: string;
    maxActivations?: number;
    expiresInDays?: number | null;
  }): Promise<SaasLicenseRecord> {
    const cleanEmail = params.buyerEmail?.trim().toLowerCase() || null;
    let buyerId: string | null = null;

    if (cleanEmail) {
      const { data: userRow } = await this.client
        .from('user_profiles')
        .select('id')
        .eq('email', cleanEmail)
        .maybeSingle();
      if (userRow?.id) buyerId = String(userRow.id);
    }

    const expiresAt =
      params.expiresInDays && params.expiresInDays > 0
        ? new Date(Date.now() + params.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

    const maxAct = Math.max(1, Math.min(1000, Math.round(params.maxActivations || 1)));
    const licenseKey = generateHotmLicenseKey();

    const { data, error } = await this.client
      .from('saas_licenses')
      .insert({
        license_key: licenseKey,
        product_id: params.productId,
        creator_id: params.creatorId,
        buyer_id: buyerId,
        buyer_email: cleanEmail,
        plan_name: (params.planName || 'Licença Comercial').trim().slice(0, 120),
        status: 'ACTIVE',
        max_activations: maxAct,
        expires_at: expiresAt,
        metadata: { source: 'manual_creator_issue' },
      })
      .select('*, products(title)')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Não foi possível gerar a licença. Verifique se a tabela saas_licenses foi migrada.');
    }

    return mapRow(data as Record<string, unknown>);
  }

  async listProductLicenses(productId: string, creatorId: string): Promise<SaasLicenseRecord[]> {
    const { data, error } = await this.client
      .from('saas_licenses')
      .select('*, products(title)')
      .eq('product_id', productId)
      .eq('creator_id', creatorId)
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map((r) => mapRow(r as Record<string, unknown>));
  }

  async listBuyerLicenses(buyerId: string, buyerEmail?: string | null): Promise<SaasLicenseRecord[]> {
    let query = this.client
      .from('saas_licenses')
      .select('*, products(title)')
      .order('created_at', { ascending: false });

    if (buyerEmail) {
      query = query.or(`buyer_id.eq.${buyerId},buyer_email.eq.${buyerEmail.toLowerCase()}`);
    } else {
      query = query.eq('buyer_id', buyerId);
    }

    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => mapRow(r as Record<string, unknown>));
  }

  async updateLicenseStatus(params: {
    licenseId: string;
    productId: string;
    creatorId: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
    reason?: string;
  }): Promise<SaasLicenseRecord> {
    const updatePayload: Record<string, unknown> = {
      status: params.status,
      updated_at: new Date().toISOString(),
    };

    if (params.status === 'REVOKED') {
      updatePayload.revoked_at = new Date().toISOString();
      updatePayload.revoke_reason = params.reason || 'Revogada pelo criador';
    } else if (params.status === 'ACTIVE') {
      updatePayload.revoked_at = null;
      updatePayload.revoke_reason = null;
    }

    const { data, error } = await this.client
      .from('saas_licenses')
      .update(updatePayload)
      .eq('id', params.licenseId)
      .eq('product_id', params.productId)
      .eq('creator_id', params.creatorId)
      .select('*, products(title)')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Licença não encontrada ou sem permissão');
    }

    return mapRow(data as Record<string, unknown>);
  }

  /**
   * Liberta todos os domínios/dispositivos vinculados a uma licença (permite migração de domínio).
   */
  async resetLicenseActivations(params: {
    licenseId: string;
    productId: string;
    creatorId: string;
  }): Promise<SaasLicenseRecord> {
    const { data, error } = await this.client
      .from('saas_licenses')
      .update({
        activation_count: 0,
        activated_domains: [],
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.licenseId)
      .eq('product_id', params.productId)
      .eq('creator_id', params.creatorId)
      .select('*, products(title)')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Licença não encontrada ou sem permissão');
    }

    return mapRow(data as Record<string, unknown>);
  }

  /**
   * API Pública de verificação e activação de chave de licença por qualquer SaaS externo.
   */
  async verifyLicense(params: {
    licenseKey: string;
    productId?: string;
    instanceId?: string;
    domain?: string;
    activate?: boolean;
  }): Promise<VerifyLicenseResult> {
    const cleanKey = params.licenseKey.trim().toUpperCase();
    if (!/^HOTM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleanKey)) {
      return {
        valid: false,
        status: 'NOT_FOUND',
        licenseKey: cleanKey,
        reason: 'Formato de chave inválido (esperado HOTM-XXXX-XXXX-XXXX).',
      };
    }

    let query = this.client
      .from('saas_licenses')
      .select('*, products(title)')
      .eq('license_key', cleanKey);

    if (params.productId) {
      query = query.eq('product_id', params.productId);
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) {
      return {
        valid: false,
        status: 'NOT_FOUND',
        licenseKey: cleanKey,
        reason: 'Chave de licença não encontrada.',
      };
    }

    const lic = mapRow(data as Record<string, unknown>);

    if (lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now()) {
      if (lic.status === 'ACTIVE') {
        await this.client
          .from('saas_licenses')
          .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
          .eq('id', lic.id);
      }
      return {
        valid: false,
        status: 'EXPIRED',
        licenseKey: lic.licenseKey,
        productId: lic.productId,
        productTitle: lic.productTitle,
        planName: lic.planName,
        expiresAt: lic.expiresAt,
        reason: 'Esta licença expirou.',
      };
    }

    if (lic.status !== 'ACTIVE') {
      return {
        valid: false,
        status: lic.status,
        licenseKey: lic.licenseKey,
        productId: lic.productId,
        productTitle: lic.productTitle,
        planName: lic.planName,
        reason:
          lic.status === 'REVOKED'
            ? lic.revokeReason || 'Licença revogada.'
            : 'Licença temporariamente suspensa pelo criador.',
      };
    }

    let activationCount = lic.activationCount;
    let activated = false;

    if (params.activate && (params.instanceId || params.domain)) {
      const targetInstance = (params.instanceId || params.domain || '').trim().slice(0, 120);
      const alreadyBound = lic.activatedDomains.some((d) => d.instanceId === targetInstance);

      if (alreadyBound) {
        activated = true;
      } else if (lic.activationCount >= lic.maxActivations) {
        return {
          valid: false,
          status: lic.status,
          licenseKey: lic.licenseKey,
          productId: lic.productId,
          productTitle: lic.productTitle,
          planName: lic.planName,
          activationCount: lic.activationCount,
          maxActivations: lic.maxActivations,
          reason: `Limite máximo de activações atingido (${lic.activationCount}/${lic.maxActivations}).`,
        };
      } else {
        const nextDomains: ActivatedInstance[] = [
          ...lic.activatedDomains,
          {
            instanceId: targetInstance,
            domain: params.domain?.trim().slice(0, 120) || null,
            activatedAt: new Date().toISOString(),
          },
        ];
        activationCount = nextDomains.length;
        activated = true;

        await this.client
          .from('saas_licenses')
          .update({
            activation_count: activationCount,
            activated_domains: nextDomains,
            updated_at: new Date().toISOString(),
          })
          .eq('id', lic.id);
      }
    }

    return {
      valid: true,
      status: 'ACTIVE',
      licenseKey: lic.licenseKey,
      productId: lic.productId,
      productTitle: lic.productTitle,
      planName: lic.planName,
      buyerEmail: lic.buyerEmail,
      expiresAt: lic.expiresAt,
      activationCount,
      maxActivations: lic.maxActivations,
      activated,
    };
  }
}
