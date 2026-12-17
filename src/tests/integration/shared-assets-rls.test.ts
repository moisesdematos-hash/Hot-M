import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import {
  SharedAssetsService,
  buildCanonicalStoragePath,
} from '@/modules/ai-studio/shared-assets-service';
import { createInMemorySharedAssetsSupabase } from '../unit/shared-assets-service.test';

describe('Phase 2 — Shared Assets & digital_assets Storage Security / RLS', () => {
  const ownerA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const coproducerC = '33333333-3333-4333-8333-333333333333';
  const buyerD = '44444444-4444-4444-8444-444444444444';
  const adminE = '55555555-5555-4555-8555-555555555555';
  const productId = '66666666-6666-4666-8666-666666666666';

  it('enforces strict isolation: blocks anonymous & other users, grants SELECT-only to active coproducer, preserves buyer entitlement access', async () => {
    const { client, tables } = createInMemorySharedAssetsSupabase();
    tables.products.push({
      id: productId,
      creator_id: ownerA,
      title: 'Produto Protegido',
      asset_file_url: buildCanonicalStoragePath(ownerA, productId, 'entregavel.pdf'),
    });
    tables.product_partners.push({
      id: '77777777-7777-4777-8777-777777777777',
      product_id: productId,
      partner_id: coproducerC,
    });
    tables.entitlements.push({
      id: '88888888-8888-4888-8888-888888888888',
      buyer_id: buyerD,
      product_id: productId,
      is_active: true,
    });

    const service = new SharedAssetsService(client);

    const privateAsset = await service.createAsset(ownerA, {
      sourceStudio: 'EBOOK',
      assetKind: 'SCRIPT',
      title: 'Roteiro Privado de A',
      visibility: 'PRIVATE',
      metadata: {},
    });

    const collabAsset = await service.createAsset(ownerA, {
      productId,
      sourceStudio: 'EBOOK',
      assetKind: 'EBOOK_PDF',
      title: 'Entregável Compartilhado com Coprodutor',
      storageBucket: 'digital_assets',
      storagePath: buildCanonicalStoragePath(ownerA, productId, 'entregavel.pdf'),
      visibility: 'COLLABORATORS',
      metadata: {},
    });

    const publishedAsset = await service.createAsset(ownerA, {
      productId,
      sourceStudio: 'EBOOK',
      assetKind: 'COVER_IMAGE',
      title: 'Capa Pública',
      visibility: 'PUBLISHED',
      metadata: {},
    });

    // 1. Anonymous user: blocked from PRIVATE and COLLABORATORS, allowed on PUBLISHED
    expect(await service.canReadAsset(null, [], privateAsset)).toBe(false);
    expect(await service.canReadAsset(null, [], collabAsset)).toBe(false);
    expect(await service.canReadAsset(null, [], publishedAsset)).toBe(true);

    // 2. Unrelated authenticated user B: blocked from PRIVATE and COLLABORATORS (read, update, delete)
    await expect(service.getAssetById(userB, ['CREATOR'], privateAsset.id)).rejects.toThrow(/FORBIDDEN/);
    await expect(service.getAssetById(userB, ['CREATOR'], collabAsset.id)).rejects.toThrow(/FORBIDDEN/);
    await expect(
      service.updateAsset(userB, ['CREATOR'], privateAsset.id, { title: 'Hacked' })
    ).rejects.toThrow(/FORBIDDEN/);
    await expect(service.softDeleteAsset(userB, ['CREATOR'], privateAsset.id)).rejects.toThrow(/FORBIDDEN/);

    // 3. Cross-user digital_assets path injection blocked
    await expect(
      service.createAsset(userB, {
        sourceStudio: 'EBOOK',
        assetKind: 'EBOOK_PDF',
        title: 'Tentativa Path Traversal',
        storageBucket: 'digital_assets',
        storagePath: `${ownerA}/roubado.pdf`,
        visibility: 'PRIVATE',
        metadata: {},
      })
    ).rejects.toThrow(/INVALID_STORAGE_PATH/);

    // 4. Active coproducer C: SELECT allowed on COLLABORATORS, blocked on PRIVATE, blocked on UPDATE and DELETE
    const readByCoprod = await service.getAssetById(coproducerC, ['CREATOR'], collabAsset.id);
    expect(readByCoprod.id).toBe(collabAsset.id);
    await expect(service.getAssetById(coproducerC, ['CREATOR'], privateAsset.id)).rejects.toThrow(/FORBIDDEN/);
    await expect(
      service.updateAsset(coproducerC, ['CREATOR'], collabAsset.id, { title: 'Edit sem permissão' })
    ).rejects.toThrow(/FORBIDDEN/);
    await expect(service.softDeleteAsset(coproducerC, ['CREATOR'], collabAsset.id)).rejects.toThrow(/FORBIDDEN/);

    // 5. Legitimate buyer D with active entitlement keeps read access to purchased product deliverable
    const readByBuyer = await service.getAssetById(buyerD, ['BUYER'], collabAsset.id);
    expect(readByBuyer.id).toBe(collabAsset.id);

    // 6. Admin RBAC retains audit read & admin delete capability without bypassing ownership edit rule
    expect(await service.canReadAsset(adminE, ['ADMIN'], privateAsset)).toBe(true);
    expect(service.canEditAsset(adminE, privateAsset)).toBe(false);
    expect(service.canDeleteAsset(adminE, ['ADMIN'], privateAsset)).toBe(true);
  });

  it('validates the Phase 2 SQL migration fixes digital_assets Storage RLS and leaves ledger untouched', () => {
    const migrationPath = path.resolve(
      process.cwd(),
      'supabase/migrations/20260326000000_phase2_shared_assets_and_storage_rls.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');

    // Removes vulnerable broad read policy on digital_assets
    expect(sql).toContain('DROP POLICY IF EXISTS "Authenticated read own digital_assets" ON storage.objects');
    // Enforces strict owner / buyer entitlement / active coproducer / admin RBAC on digital_assets
    expect(sql).toContain('CREATE POLICY "hotm_digital_assets_select_authorized"');
    expect(sql).toContain("(storage.foldername(name))[1] = auth.uid()::text");
    expect(sql).toContain('FROM public.entitlements e');
    expect(sql).toContain('public.hotm_is_product_partner');
    expect(sql).toContain("AND ur.role_id IN ('ADMIN', 'SUPER_ADMIN')");
    // Transactional + precheck + rollback strategy
    expect(sql).toContain('BEGIN;');
    expect(sql).toContain('COMMIT;');
    expect(sql).toContain('MIGRATION_PRECHECK_FAILED');
    expect(sql).toContain('ESTRATÉGIA DE ROLLBACK');
    // Zero touches to financial ledger
    expect(sql).not.toMatch(/ledger_entries|ledger_transactions|ledger_accounts/i);
  });
});
