import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CommercialReadinessService } from '@/modules/products/commercial-readiness';
import { WhiteboardProjectService } from '@/modules/ai-studio/whiteboard-project-service';

type Row = Record<string, unknown>;

function createInMemoryCommerceSupabase() {
  const tables: Record<string, Row[]> = {
    whiteboard_projects: [],
    products: [],
    offers: [],
    prices: [],
    sales_pages: [],
    courses: [],
    course_modules: [],
    course_lessons: [],
    affiliate_programs: [],
  };

  let seq = 1;
  const nextUuid = () => `70000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

  function from(tableName: string) {
    const rows = tables[tableName] || (tables[tableName] = []);
    const filters: Array<(r: Row) => boolean> = [];
    let pendingUpdate: Row | null = null;
    let pendingInsert: Row | null = null;
    let limitCount: number | null = null;

    const applyFilters = () => {
      let result = rows.filter((r) => filters.every((fn) => fn(r)));
      if (limitCount !== null) result = result.slice(0, limitCount);
      return result;
    };

    const builder: Record<string, unknown> = {
      select() {
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      order() {
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      insert(payload: Row) {
        pendingInsert = {
          id: nextUuid(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...payload,
        };
        rows.push(pendingInsert);
        return builder;
      },
      update(patch: Row) {
        pendingUpdate = patch;
        return builder;
      },
      async single() {
        if (pendingInsert) return { data: pendingInsert, error: null };
        const matched = applyFilters();
        if (pendingUpdate) matched.forEach((r) => Object.assign(r, pendingUpdate));
        return matched[0]
          ? { data: matched[0], error: null }
          : { data: null, error: { message: 'Not found' } };
      },
      async maybeSingle() {
        const matched = applyFilters();
        return { data: matched[0] ?? null, error: null };
      },
      then(resolve: (res: { data: Row[]; error: null }) => void) {
        if (pendingInsert) {
          resolve({ data: [pendingInsert], error: null });
          return;
        }
        const matched = applyFilters();
        if (pendingUpdate) matched.forEach((r) => Object.assign(r, pendingUpdate));
        resolve({ data: matched, error: null });
      },
    };

    return builder;
  }

  return { client: { from } as unknown as SupabaseClient, tables };
}

describe('Phase 4 — CommercialReadinessService, Publication Guard & Hotplace Integrity', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '22222222-2222-4222-8222-222222222222';
  const productId = '33333333-3333-4333-8333-333333333333';
  const offerId = '44444444-4444-4444-8444-444444444444';

  function seedCompleteProduct(tables: Record<string, Row[]>) {
    tables.products.push({
      id: productId,
      creator_id: ownerId,
      title: 'Manual Prático de Finanças BODIVA',
      slug: 'manual-financas-bodiva',
      description: 'Guia completo passo a passo sobre investimentos em títulos do tesouro em Angola.',
      product_type: 'DIGITAL_DOWNLOAD',
      status: 'DRAFT',
      cover_image_url: 'https://cdn.hot-m.ao/product_covers/capa.jpg',
      asset_file_url: `${ownerId}/${productId}/manual.pdf`,
    });
    tables.offers.push({
      id: offerId,
      product_id: productId,
      is_default: true,
      is_active: true,
    });
    tables.prices.push({
      id: '55555555-5555-4555-8555-555555555555',
      offer_id: offerId,
      currency: 'AOA',
      amount_minor: 1500000,
      is_active: true,
    });
    tables.sales_pages.push({
      id: '66666666-6666-4666-8666-666666666666',
      product_id: productId,
      is_published: true,
    });
  }

  it('1, 8 & 9. Evaluates a complete product with valid offer, price, deliverable, cover and sales page as PRONTO', async () => {
    const { client, tables } = createInMemoryCommerceSupabase();
    seedCompleteProduct(tables);

    const service = new CommercialReadinessService(client);
    const report = await service.evaluate(productId, { userId: ownerId, roles: ['CREATOR'] });

    expect(report.status).toBe('PRONTO');
    expect(report.canPublish).toBe(true);
    expect(report.pendingRequirements).toHaveLength(0);
    expect(report.blockers).toHaveLength(0);
    expect(report.offerSummary.amountMinor).toBe(1500000);
    expect(report.offerSummary.currency).toBe('AOA');
    expect(report.validatedAt).toBeTruthy();
  });

  it('2, 4 & 6. Marks product without offer or without explicit price as PENDENTE (blocks publication)', async () => {
    const { client, tables } = createInMemoryCommerceSupabase();
    seedCompleteProduct(tables);
    tables.prices.length = 0;

    const service = new CommercialReadinessService(client);
    const noPriceReport = await service.evaluate(productId, { userId: ownerId, roles: ['CREATOR'] });
    expect(noPriceReport.status).toBe('PENDENTE');
    expect(noPriceReport.canPublish).toBe(false);
    expect(noPriceReport.pendingRequirements.some((r) => r.code === 'PRICE_MISSING')).toBe(true);
    expect(noPriceReport.offerSummary.amountMinor).toBeNull();

    tables.offers.length = 0;
    const noOfferReport = await service.evaluate(productId, { userId: ownerId, roles: ['CREATOR'] });
    expect(noOfferReport.status).toBe('PENDENTE');
    expect(noOfferReport.canPublish).toBe(false);
    expect(noOfferReport.pendingRequirements.some((r) => r.code === 'OFFER_MISSING')).toBe(true);
  });

  it('3, 5 & 7. Marks negative price, suspended product, or invalid affiliate commission as BLOQUEADO', async () => {
    const { client, tables } = createInMemoryCommerceSupabase();
    seedCompleteProduct(tables);
    tables.prices[0].amount_minor = -5000;

    const service = new CommercialReadinessService(client);
    const negReport = await service.evaluate(productId, { userId: ownerId, roles: ['CREATOR'] });
    expect(negReport.status).toBe('BLOQUEADO');
    expect(negReport.canPublish).toBe(false);
    expect(negReport.blockers.some((b) => b.code === 'PRICE_NEGATIVE')).toBe(true);

    // Fix price, introduce invalid affiliate commission_percentage (> 75)
    tables.prices[0].amount_minor = 1500000;
    tables.affiliate_programs.push({
      id: '88888888-8888-4888-8888-888888888888',
      product_id: productId,
      commission_percentage: 95,
      cookie_duration_days: 30,
      is_active: true,
    });
    const badAffReport = await service.evaluate(productId, { userId: ownerId, roles: ['CREATOR'] });
    expect(badAffReport.status).toBe('BLOQUEADO');
    expect(badAffReport.blockers.some((b) => b.code === 'AFFILIATE_COMMISSION_INVALID')).toBe(true);

    // Fix affiliate commission -> returns to PRONTO
    tables.affiliate_programs[0].commission_percentage = 30;
    const okAffReport = await service.evaluate(productId, { userId: ownerId, roles: ['CREATOR'] });
    expect(okAffReport.status).toBe('PRONTO');
    expect(okAffReport.affiliateSummary).toEqual({
      enabled: true,
      commissionPercentage: 30,
      valid: true,
    });
  });

  it('10. Enforces strict ownership and RBAC isolation on readiness evaluation', async () => {
    const { client, tables } = createInMemoryCommerceSupabase();
    seedCompleteProduct(tables);
    const service = new CommercialReadinessService(client);

    await expect(
      service.evaluate(productId, { userId: otherUserId, roles: ['CREATOR'] })
    ).rejects.toThrow(/FORBIDDEN/);

    // Admin can audit readiness
    const adminReport = await service.evaluate(productId, { userId: otherUserId, roles: ['ADMIN'] });
    expect(adminReport.status).toBe('PRONTO');
  });

  it('14. Integrates Project Hub -> Product -> CommercialReadinessService end-to-end without artificial prices', async () => {
    const { client, tables } = createInMemoryCommerceSupabase();
    const projectService = new WhiteboardProjectService(client);
    const readinessService = new CommercialReadinessService(client);

    const proj = await projectService.createProject(ownerId, {
      productId: null,
      title: 'Curso Whiteboard 2.0 Completo',
      mode: 'WHITEBOARD',
      visualStyle: 'COLORFUL_PREMIUM',
      aspectRatio: '16:9',
      language: 'pt-AO',
      topic: 'Produção de vídeos educativos animados para Angola',
      summary: 'Aprenda a produzir vídeos Whiteboard profissionais com voz neural HD.',
      suggestedPriceMinor: null,
      currency: 'AOA',
      productionStatus: 'IN_PROGRESS',
      scenes: [],
    });

    // Promote without price -> product stays DRAFT and PENDENTE
    const promoted = await projectService.promoteToProduct(ownerId, proj.id, {
      enableAffiliate: false,
    });
    const pendingCheck = await readinessService.evaluate(promoted.productId, {
      userId: ownerId,
      roles: ['CREATOR'],
    });
    expect(pendingCheck.status).toBe('PENDENTE');
    expect(pendingCheck.canPublish).toBe(false);

    // Owner explicitly sets price, cover, deliverable, and publishes sales page -> PRONTO
    await projectService.promoteToProduct(ownerId, proj.id, {
      priceAmountMinor: 1990000,
      currency: 'AOA',
      enableAffiliate: true,
      affiliateCommissionPercentage: 25,
    });
    tables.products[0].cover_image_url = 'https://cdn.hot-m.ao/product_covers/wb.mp4';
    tables.products[0].asset_file_url = `${ownerId}/${promoted.productId}/curso.zip`;
    tables.sales_pages.push({
      id: '99999999-9999-4999-8999-999999999999',
      product_id: promoted.productId,
      is_published: true,
    });

    const readyCheck = await readinessService.evaluate(promoted.productId, {
      userId: ownerId,
      roles: ['CREATOR'],
    });
    expect(readyCheck.status).toBe('PRONTO');
    expect(readyCheck.canPublish).toBe(true);
  });

  it('11, 12, 13 & 15. Verifies zero commission_percent bugs, zero 25.000 Kz fallbacks in marketplace/sales-pages, and no silent auto-publish', () => {
    const autoPrepareSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/api/v1/ai-studio/auto-prepare-product/route.ts'),
      'utf8'
    );
    const marketplaceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/api/v1/marketplace/route.ts'),
      'utf8'
    );
    const salesPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/api/v1/sales-pages/[slug]/route.ts'),
      'utf8'
    );
    const statusRouteSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/api/v1/products/[id]/status/route.ts'),
      'utf8'
    );

    // No commission_percent typo anywhere in commercial routes
    expect(autoPrepareSrc).not.toMatch(/\bcommission_percent\b/);
    expect(autoPrepareSrc).toContain('commission_percentage');
    expect(marketplaceSrc).not.toMatch(/\bcommission_percent\b/);
    expect(marketplaceSrc).toContain('commission_percentage');

    // No artificial 25.000 Kz fallback in marketplace or sales pages
    expect(marketplaceSrc).not.toContain('2500000');
    expect(salesPageSrc).not.toContain('2500000');

    // AI auto-prepare never auto-publishes products without explicit user action
    expect(autoPrepareSrc).not.toContain("status: 'PUBLISHED'");
    // Explicit publish route enforces CommercialReadinessService
    expect(statusRouteSrc).toContain('CommercialReadinessService');
    expect(statusRouteSrc).toContain('PUBLICACAO_BLOQUEADA');
  });
});
