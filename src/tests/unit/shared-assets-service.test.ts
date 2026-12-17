import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  SharedAssetsService,
  buildCanonicalStoragePath,
} from '@/modules/ai-studio/shared-assets-service';

type Row = Record<string, unknown>;

export function createInMemorySharedAssetsSupabase() {
  const tables: Record<string, Row[]> = {
    studio_shared_assets: [],
    whiteboard_projects: [],
    products: [],
    courses: [],
    course_modules: [],
    course_lessons: [],
    sales_pages: [],
    entitlements: [],
    product_partners: [],
  };

  let seq = 1;
  const nextUuid = () => `20000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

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

describe('Phase 2 — SharedAssetsService (5 Cross-Studio Flows & Asset Lifecycle)', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const projectId = '33333333-3333-4333-8333-333333333333';
  const productId = '44444444-4444-4444-8444-444444444444';

  it('executes all 5 cross-Studio flows by reference without duplicating storage binaries', async () => {
    const { client, tables } = createInMemorySharedAssetsSupabase();
    tables.whiteboard_projects.push({
      id: projectId,
      user_id: ownerId,
      title: 'Projeto Multi-Studio',
      scenes: [],
      active_studios: ['EBOOK'],
    });
    tables.products.push({
      id: productId,
      creator_id: ownerId,
      title: 'Curso Completo Finanças Angola',
      cover_image_url: null,
      asset_file_url: null,
    });

    const service = new SharedAssetsService(client);

    // Flow 1: eBook chapter -> Whiteboard Studio 2.0 script + scene
    const chapter = await service.createAsset(ownerId, {
      projectId,
      productId,
      sourceStudio: 'EBOOK',
      assetKind: 'CHAPTER',
      title: 'Capítulo 1: Como Investir na BODIVA',
      contentText: 'Explicação passo a passo de Bilhetes e Obrigações do Tesouro.',
      visibility: 'PRIVATE',
      metadata: {},
    });

    const f1 = await service.reuseAsset(ownerId, ['CREATOR'], chapter.id, {
      flow: 'EBOOK_TO_WHITEBOARD',
      targetProjectId: projectId,
    });
    expect(f1.duplicatedStorageBinary).toBe(false);
    expect(f1.derivedAsset?.version).toBe(2);
    expect(f1.derivedAsset?.parentAssetId).toBe(chapter.id);
    expect((tables.whiteboard_projects[0].scenes as unknown[]).length).toBe(1);
    expect(tables.whiteboard_projects[0].active_studios).toContain('WHITEBOARD');

    // Flow 2 & 3: Whiteboard MP4 -> Product Hotplace Preview + LMS Lesson
    const videoAsset = await service.createAsset(ownerId, {
      projectId,
      productId,
      sourceStudio: 'WHITEBOARD',
      assetKind: 'VIDEO_MP4',
      title: 'Aula 1 Animada BODIVA',
      storageBucket: 'course_videos',
      storagePath: buildCanonicalStoragePath(ownerId, projectId, 'aula1.mp4'),
      publicUrl: 'https://cdn.hot-m.ao/course_videos/aula1.mp4',
      visibility: 'COLLABORATORS',
      metadata: {},
    });

    const f2 = await service.reuseAsset(ownerId, ['CREATOR'], videoAsset.id, {
      flow: 'WHITEBOARD_TO_PRODUCT_PREVIEW',
      targetProductId: productId,
    });
    expect(f2.duplicatedStorageBinary).toBe(false);
    expect(tables.products[0].cover_image_url).toBe('https://cdn.hot-m.ao/course_videos/aula1.mp4');

    const f3 = await service.reuseAsset(ownerId, ['CREATOR'], videoAsset.id, {
      flow: 'WHITEBOARD_TO_LMS_LESSON',
      targetProductId: productId,
      lessonTitle: 'Introdução à BODIVA',
    });
    expect(f3.duplicatedStorageBinary).toBe(false);
    expect(f3.lessonId).toBeTruthy();
    expect(tables.course_lessons).toHaveLength(1);
    expect(tables.course_lessons[0].video_url).toBe('https://cdn.hot-m.ao/course_videos/aula1.mp4');

    // Flow 4: Cover image -> Sales Page
    const coverAsset = await service.createAsset(ownerId, {
      projectId,
      productId,
      sourceStudio: 'EBOOK',
      assetKind: 'COVER_IMAGE',
      title: 'Capa Oficial BODIVA',
      storageBucket: 'product_covers',
      storagePath: buildCanonicalStoragePath(ownerId, projectId, 'capa.png'),
      publicUrl: 'https://cdn.hot-m.ao/product_covers/capa.png',
      visibility: 'PUBLISHED',
      metadata: {},
    });

    const f4 = await service.reuseAsset(ownerId, ['CREATOR'], coverAsset.id, {
      flow: 'STUDIO_TO_SALES_PAGE',
      targetProductId: productId,
    });
    expect(f4.duplicatedStorageBinary).toBe(false);
    expect(tables.sales_pages).toHaveLength(1);
    expect(tables.sales_pages[0].hero_image_url).toBe('https://cdn.hot-m.ao/product_covers/capa.png');

    // Flow 5: Final PDF -> Product Deliverable (digital_assets canonical owner prefix)
    const pdfPath = buildCanonicalStoragePath(ownerId, productId, 'guia_bodiva.pdf');
    const pdfAsset = await service.createAsset(ownerId, {
      projectId,
      productId,
      sourceStudio: 'EBOOK',
      assetKind: 'EBOOK_PDF',
      title: 'Guia BODIVA Final PDF',
      storageBucket: 'digital_assets',
      storagePath: pdfPath,
      visibility: 'PRIVATE',
      metadata: {},
    });

    const f5 = await service.reuseAsset(ownerId, ['CREATOR'], pdfAsset.id, {
      flow: 'STUDIO_TO_DELIVERABLE',
      targetProductId: productId,
    });
    expect(f5.duplicatedStorageBinary).toBe(false);
    expect(tables.products[0].asset_file_url).toBe(pdfPath);

    // Project Hub history lists all assets including derived versions
    const history = await service.getAssetHistory(ownerId, ['CREATOR'], projectId);
    expect(history.length).toBeGreaterThanOrEqual(5);
  });

  it('blocks deleting an active deliverable with buyers and supports soft-delete + restore otherwise', async () => {
    const { client, tables } = createInMemorySharedAssetsSupabase();
    const pdfPath = buildCanonicalStoragePath(ownerId, productId, 'livro_vendido.pdf');
    tables.products.push({
      id: productId,
      creator_id: ownerId,
      title: 'Livro com Compradores',
      asset_file_url: pdfPath,
    });
    tables.entitlements.push({
      id: '99999999-9999-4999-8999-999999999999',
      buyer_id: '88888888-8888-4888-8888-888888888888',
      product_id: productId,
      is_active: true,
    });

    const service = new SharedAssetsService(client);
    const activeDeliverable = await service.createAsset(ownerId, {
      productId,
      sourceStudio: 'EBOOK',
      assetKind: 'EBOOK_PDF',
      title: 'PDF Oficial',
      storageBucket: 'digital_assets',
      storagePath: pdfPath,
      visibility: 'PRIVATE',
      metadata: {},
    });

    await expect(
      service.softDeleteAsset(ownerId, ['CREATOR'], activeDeliverable.id)
    ).rejects.toThrow(/ASSET_IN_USE/);

    // Non-deliverable draft can be soft-deleted and restored
    const draft = await service.createAsset(ownerId, {
      sourceStudio: 'WHITEBOARD',
      assetKind: 'SCRIPT',
      title: 'Rascunho Temporário',
      contentText: 'Texto teste',
      visibility: 'PRIVATE',
      metadata: {},
    });

    await service.softDeleteAsset(ownerId, ['CREATOR'], draft.id);
    const activeList = await service.listAssets(ownerId, ['CREATOR']);
    expect(activeList.find((a) => a.id === draft.id)).toBeUndefined();

    const restored = await service.updateAsset(ownerId, ['CREATOR'], draft.id, { restore: true });
    expect(restored.deletedAt).toBeNull();
  });
});
