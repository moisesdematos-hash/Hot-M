import { describe, expect, it } from 'vitest';
import {
  extractRawApiKeyFromRequest,
  generateSignedAgentApiKey,
  hashApiKey,
  verifySignedAgentApiKeyFormat,
} from '@/core/security/agent-api-keys';
import { HOTM_AUTONOMOUS_TOOLS } from '@/modules/agents/autonomous-gateway-service';

const SECRET = 'test-service-role-secret';

describe('HOT-M Agent API Keys (hotm_sk_live_)', () => {
  it('generates a signed key that verifies and resolves user + key id', () => {
    const gen = generateSignedAgentApiKey({ userId: 'user-123', keyId: 'key-abc', secret: SECRET });
    expect(gen.rawToken.startsWith('hotm_sk_live_')).toBe(true);
    expect(gen.keyHash).toBe(hashApiKey(gen.rawToken));

    const parsed = verifySignedAgentApiKeyFormat({ rawToken: gen.rawToken, secret: SECRET });
    expect(parsed).not.toBeNull();
    expect(parsed?.userId).toBe('user-123');
    expect(parsed?.keyId).toBe('key-abc');
  });

  it('rejects tampered signatures, wrong secrets and malformed tokens', () => {
    const gen = generateSignedAgentApiKey({ userId: 'u1', keyId: 'k1', secret: SECRET });
    const tampered = gen.rawToken.slice(0, -2) + (gen.rawToken.endsWith('AA') ? 'BB' : 'AA');
    expect(verifySignedAgentApiKeyFormat({ rawToken: tampered, secret: SECRET })).toBeNull();
    expect(verifySignedAgentApiKeyFormat({ rawToken: gen.rawToken, secret: 'other' })).toBeNull();
    expect(verifySignedAgentApiKeyFormat({ rawToken: 'hotm_sk_live_garbage', secret: SECRET })).toBeNull();
    expect(verifySignedAgentApiKeyFormat({ rawToken: 'sk-random', secret: SECRET })).toBeNull();
  });

  it('extracts keys from Authorization Bearer or X-Hotm-Api-Key headers only', () => {
    const r1 = new Request('https://x/api', { headers: { Authorization: 'Bearer hotm_sk_live_abc.def' } });
    const r2 = new Request('https://x/api', { headers: { 'X-Hotm-Api-Key': 'hotm_sk_live_xyz.123' } });
    const r3 = new Request('https://x/api', { headers: { Authorization: 'Bearer eyJhbGciOi' } });
    expect(extractRawApiKeyFromRequest(r1)).toBe('hotm_sk_live_abc.def');
    expect(extractRawApiKeyFromRequest(r2)).toBe('hotm_sk_live_xyz.123');
    expect(extractRawApiKeyFromRequest(r3)).toBeNull();
  });

  it('exposes MCP tool definitions with schemas and no withdrawal/IBAN tools', () => {
    expect(HOTM_AUTONOMOUS_TOOLS.length).toBe(7);
    for (const t of HOTM_AUTONOMOUS_TOOLS) {
      expect(t.inputSchema.type).toBe('object');
      expect(t.name).not.toMatch(/withdraw|iban|saque/i);
    }
  });
});
