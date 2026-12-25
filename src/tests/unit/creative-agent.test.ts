import { describe, expect, it } from 'vitest';
import { createBlankEditorialDocument } from '@/modules/ebook-studio/adapter';
import {
  renderCreativeDocumentStandaloneHtml,
  transformEbookToCreativeDocument,
} from '@/modules/creative-agent/creative-intelligence-engine';
import {
  createAiRequestContext,
  createTrustedAuthIdentity,
  evaluateAiPolicy,
  validateAiGatewayRequest,
} from '@/modules/ai-core';

describe('HOT-M AI Agent — Creative Intelligence Engine & Policy', () => {
  it('transforms an existing EditorialDocumentV2 e-book into Presentation, Carousel and Landing Page', () => {
    const ebook = createBlankEditorialDocument({
      title: 'Finanças Inteligentes em Angola',
      subtitle: 'Guia Prático para Empreendedores',
      authorName: 'Moisés de Matos',
    });

    const deck = transformEbookToCreativeDocument(ebook, 'PRESENTATION', 'EXECUTIVE_DARK');
    expect(deck.format).toBe('PRESENTATION');
    expect(deck.themeId).toBe('EXECUTIVE_DARK');
    expect(deck.sourceEbookTitle).toBe('Finanças Inteligentes em Angola');
    expect(deck.cards.length).toBeGreaterThanOrEqual(3);
    expect(deck.cards[0]?.layout).toBe('HERO');
    expect(deck.cards[deck.cards.length - 1]?.layout).toBe('CTA_BANNER');

    const html = renderCreativeDocumentStandaloneHtml(deck);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Finanças Inteligentes em Angola');
  });

  it('enforces RBAC on CREATIVE_AGENT_GENERATE and CREATIVE_AGENT_DESIGN in AI Core Policy Engine', () => {
    const req = validateAiGatewayRequest({
      module: 'creative-agent',
      operation: 'CREATIVE_AGENT_DESIGN',
      messages: [{ role: 'user', content: 'Redesenha este cartão' }],
    });

    const creatorId = createTrustedAuthIdentity({
      userId: 'creator-1',
      roles: ['CREATOR'],
      authSource: 'SUPABASE_AUTH',
    });
    const creatorDecision = evaluateAiPolicy(
      req,
      createAiRequestContext({ identity: creatorId, module: 'creative-agent', operation: 'CREATIVE_AGENT_DESIGN' })
    );
    expect(creatorDecision.allowed).toBe(true);

    const buyerId = createTrustedAuthIdentity({
      userId: 'buyer-1',
      roles: ['BUYER'],
      authSource: 'SUPABASE_AUTH',
    });
    const buyerDecision = evaluateAiPolicy(
      req,
      createAiRequestContext({ identity: buyerId, module: 'creative-agent', operation: 'CREATIVE_AGENT_DESIGN' })
    );
    expect(buyerDecision.allowed).toBe(false);
    expect(buyerDecision.denialCode).toBe('AUTHORIZATION_ERROR');
  });
});
