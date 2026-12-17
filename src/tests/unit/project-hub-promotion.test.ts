import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { WhiteboardProjectService } from '@/modules/ai-studio/whiteboard-project-service';

type Row = Record<string, unknown>;

function createInMemoryProjectHubSupabase() {
  const tables: Record<string, Row[]> = {
    whiteboard_projects: [],
    products: [],
    offers: [],
    prices: [],
    affiliate_programs: [],
  };

  let seq = 1;
  const nextUuid = () =>
    `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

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
      delete() {
        return {
          eq(col: string, val: unknown) {
            filters.push((r) => r[col] === val);
            return this;
          },
          then(resolve: (res: { error: null }) => void) {
            for (let i = rows.length - 1; i >= 0; i--) {
              if (filters.every((fn) => fn(rows[i]))) rows.splice(i, 1);
            }
            resolve({ error: null });
          },
        };
      },
      async single() {
        if (pendingInsert) {
          return { data: pendingInsert, error: null };
        }
        const matched = applyFilters();
        if (pendingUpdate) {
          matched.forEach((r) => Object.assign(r, pendingUpdate));
        }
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
        if (pendingUpdate) {
          matched.forEach((r) => Object.assign(r, pendingUpdate));
        }
        resolve({ data: matched, error: null });
      },
    };

    return builder;
  }

  const client = { from } as unknown as SupabaseClient;
  return { client, tables };
}

describe('Phase 1 — Project Hub & Transactional/Idempotent Promotion', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  it('creates an independent project without productId, reopens it, and adds multiple Studios', async () => {
    const { client } = createInMemoryProjectHubSupabase();
    const service = new WhiteboardProjectService(client);

    const created = await service.createProject(userId, {
      productId: null,
      title: 'Guia de Investimentos BODIVA',
      mode: 'EBOOK',
      visualStyle: 'COLORFUL_PREMIUM',
      aspectRatio: '16:9',
      language: 'pt-AO',
      topic: 'Títulos do Tesouro em Angola',
      summary: 'Manual prático para investir na BODIVA com segurança.',
      niche: 'FINANCE',
      suggestedPriceMinor: 1500000,
      currency: 'AOA',
      productionStatus: 'IDEATION',
      scenes: [],
    });

    expect(created.productId).toBeNull();
    expect(created.mode).toBe('EBOOK');
    expect(created.activeStudios).toEqual(['EBOOK']);
    expect(created.suggestedPriceMinor).toBe(1500000);

    const updated = await service.updateProject(userId, created.id, {
      mode: 'WHITEBOARD',
      productionStatus: 'IN_PROGRESS',
    });

    expect(updated.activeStudios).toEqual(['EBOOK', 'WHITEBOARD']);
    expect(updated.productionStatus).toBe('IN_PROGRESS');
  });

  it('promotes a project with a real price into DRAFT product + active offer + real price without duplicates on repeat', async () => {
    const { client, tables } = createInMemoryProjectHubSupabase();
    const service = new WhiteboardProjectService(client);

    const proj = await service.createProject(userId, {
      productId: null,
      title: 'Curso Completo Multicaixa',
      mode: 'HYBRID',
      visualStyle: 'COLORFUL_PREMIUM',
      aspectRatio: '16:9',
      language: 'pt-AO',
      topic: 'Automação de vendas em Angola',
      summary: 'Aprenda a vender no piloto automático com Multicaixa Express.',
      suggestedPriceMinor: 1500000,
      currency: 'AOA',
      productionStatus: 'READY_FOR_COMMERCE',
      scenes: [],
    });

    const first = await service.promoteToProduct(userId, proj.id, {
      enableAffiliate: false,
    });

    expect(first.created).toBe(true);
    expect(first.status).toBe('DRAFT');
    expect(first.priceAmountMinor).toBe(1500000);
    expect(first.commercialReadiness).toBe('EM_PREPARACAO');
    expect(tables.products).toHaveLength(1);
    expect(tables.offers).toHaveLength(1);
    expect(tables.prices).toHaveLength(1);
    expect(tables.affiliate_programs).toHaveLength(0);

    // Repeat promotion twice -> idempotent, ZERO duplicates
    const second = await service.promoteToProduct(userId, proj.id, {
      enableAffiliate: false,
      priceAmountMinor: 1800000,
    });
    const third = await service.promoteToProduct(userId, proj.id, {
      enableAffiliate: false,
      priceAmountMinor: 1800000,
    });

    expect(second.created).toBe(false);
    expect(second.productId).toBe(first.productId);
    expect(third.productId).toBe(first.productId);
    expect(tables.products).toHaveLength(1);
    expect(tables.offers).toHaveLength(1);
    expect(tables.prices).toHaveLength(1);
    expect(tables.prices[0].amount_minor).toBe(1800000);
  });

  it('never invents a 25.000 Kz fallback price when price is undefined, keeping product DRAFT/PENDENTE', async () => {
    const { client, tables } = createInMemoryProjectHubSupabase();
    const service = new WhiteboardProjectService(client);

    const proj = await service.createProject(userId, {
      productId: null,
      title: 'Projeto Sem Preço Definido',
      mode: 'EBOOK',
      visualStyle: 'COLORFUL_PREMIUM',
      aspectRatio: '16:9',
      language: 'pt-AO',
      topic: 'Rascunho inicial',
      suggestedPriceMinor: null,
      currency: 'AOA',
      productionStatus: 'IDEATION',
      scenes: [],
    });

    const result = await service.promoteToProduct(userId, proj.id, {
      enableAffiliate: false,
    });

    expect(result.status).toBe('DRAFT');
    expect(result.priceAmountMinor).toBeNull();
    expect(result.offerId).toBeNull();
    expect(result.priceId).toBeNull();
    expect(result.commercialReadiness).toBe('PENDENTE');
    expect(result.missingFields).toContain('PRICE');
    expect(tables.offers).toHaveLength(0);
    expect(tables.prices).toHaveLength(0);
  });

  it('activates affiliates optionally using canonical commission_percentage and rejects invalid rates', async () => {
    const { client, tables } = createInMemoryProjectHubSupabase();
    const service = new WhiteboardProjectService(client);

    const proj = await service.createProject(userId, {
      productId: null,
      title: 'Curso Com Afiliados Opcionais',
      mode: 'WHITEBOARD',
      visualStyle: 'COLORFUL_PREMIUM',
      aspectRatio: '16:9',
      language: 'pt-AO',
      topic: 'Vendas com parceiros',
      suggestedPriceMinor: 2000000,
      currency: 'AOA',
      productionStatus: 'READY_FOR_COMMERCE',
      scenes: [],
    });

    await expect(
      service.promoteToProduct(userId, proj.id, {
        enableAffiliate: true,
        affiliateCommissionPercentage: 90,
      })
    ).rejects.toThrow(/INVALID_COMMISSION/);

    await service.promoteToProduct(userId, proj.id, {
      enableAffiliate: true,
      affiliateCommissionPercentage: 35,
    });

    expect(tables.affiliate_programs).toHaveLength(1);
    expect(tables.affiliate_programs[0].commission_percentage).toBe(35);
    expect(tables.affiliate_programs[0].commission_percent).toBeUndefined();
  });
});
