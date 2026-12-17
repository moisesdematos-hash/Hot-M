import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DashboardBillingPage from '@/app/dashboard/billing/page';

const BILLING_PAGE_PATH = path.resolve(process.cwd(), 'src/app/dashboard/billing/page.tsx');

describe('Fase 1B — Validação de Integração de Contrato da Página /dashboard/billing', () => {
  it('renderiza o componente DashboardBillingPage sem erros', () => {
    const html = renderToStaticMarkup(React.createElement(DashboardBillingPage));
    expect(html).toContain('Planos HOT-M PRO');
    expect(html).toContain('Saldo da Carteira');
  });

  it('integra fail-closed de storage, validação de sucesso 200, prevenção de duplo clique e ocultação segura do banner', () => {
    const pageSource = readFileSync(BILLING_PAGE_PATH, 'utf8');

    // 1. Persiste ANTES do fetch e aborta sem fetch se sessionStorage falhar
    const prepareIdx = pageSource.indexOf('prepareBillingIntent({ userId, planId: plan.id })');
    const storageCheckIdx = pageSource.indexOf("resolved.kind === 'STORAGE_UNAVAILABLE'");
    const fetchIdx = pageSource.indexOf("fetch('/api/v1/billing/activate'");
    expect(prepareIdx).toBeGreaterThan(-1);
    expect(storageCheckIdx).toBeGreaterThan(prepareIdx);
    expect(fetchIdx).toBeGreaterThan(storageCheckIdx);

    // 2. Valida sucesso real via isValidatedActivationSuccess antes de mostrar sucesso
    expect(pageSource).toContain('if (!isValidatedActivationSuccess(settledHttpStatus, isValidJson, data))');
    expect(pageSource).toContain("if (settlement === 'STORAGE_ERROR')");
    expect(pageSource).toContain('pendingStorageError');

    // 3. Ocultar aviso apenas esconde banner (não chama clearBillingIntentExplicitly e clarifica que não cancela no servidor)
    expect(pageSource).toContain('Ocultar aviso (não cancela operação no servidor)');
    expect(pageSource).toContain('onClick={() => setBannerHidden(true)}');

    // 4. Anti-duplo clique e bloqueio até wallet.userId estar carregado e sem erro/bloqueio de storage
    expect(pageSource).toContain(
      'if (inFlightRef.current || !wallet?.userId || pendingStorageError || billingRecoveryBlocked)'
    );
    expect(pageSource).toContain(
      'disabled={activatingId !== null || !wallet?.userId || !!pendingStorageError || billingRecoveryBlocked}'
    );
  });

  it('distingue explicitamente ALREADY_ACTIVATED de ACTIVATED e não depende de availableBeforeMinor/availableAfterMinor não-nulos', () => {
    const pageSource = readFileSync(BILLING_PAGE_PATH, 'utf8');

    // Mensagem dedicada para repetição idempotente (sem confundir com nova cobrança)
    expect(pageSource).toContain("data.outcome === 'ALREADY_ACTIVATED'");
    expect(pageSource).toContain('já tinha sido ativado nesta operação');
    expect(pageSource).toContain('sem nova cobrança');
    expect(pageSource).toContain('ativado com sucesso!');

    // Resiliente a availableBeforeMinor/availableAfterMinor = null devolvidos pela RPC em ALREADY_ACTIVATED
    expect(pageSource).not.toContain('availableBeforeMinor');
    expect(pageSource).not.toContain('availableAfterMinor');
  });
});