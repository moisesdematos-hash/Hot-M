import { describe, it, expect } from 'vitest';
import {
  ASSISTANT_MEMORY_MAX_MESSAGES,
  ASSISTANT_MEMORY_STORAGE_KEY,
  clearAssistantMemory,
  loadAssistantMemory,
  saveAssistantMemory,
  type PersistedChatMessage,
  type StorageLike,
} from '@/components/chat/assistant-memory-store';
import { resolveHotmMentionHref } from '@/modules/knowledge/assistant-links';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

const makeMsg = (idx: number): PersistedChatMessage => ({
  id: `msg-${idx}`,
  sender: idx % 2 === 0 ? 'user' : 'assistant',
  text: `Mensagem de teste #${idx}`,
  timestamp: '15:00',
});

describe('Assistant Persistent Memory Store', () => {
  it('1. Guarda e recupera a conversa completa, modo e agente seleccionado', () => {
    const storage = new MemoryStorage();
    const ok = saveAssistantMemory(
      {
        messages: [makeMsg(1), makeMsg(2)],
        assistantMode: 'PREPARE',
        selectedAgent: 'CFO_PRICING_AGENT',
      },
      storage
    );
    expect(ok).toBe(true);

    const loaded = loadAssistantMemory(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.messages).toHaveLength(2);
    expect(loaded?.messages[1].text).toBe('Mensagem de teste #2');
    expect(loaded?.assistantMode).toBe('PREPARE');
    expect(loaded?.selectedAgent).toBe('CFO_PRICING_AGENT');
  });

  it('2. Limita o histórico às últimas 40 mensagens para proteger a quota do navegador', () => {
    const storage = new MemoryStorage();
    const many = Array.from({ length: 65 }, (_, i) => makeMsg(i + 1));
    saveAssistantMemory({ messages: many, assistantMode: 'HELP', selectedAgent: 'AUTO' }, storage);

    const loaded = loadAssistantMemory(storage);
    expect(loaded?.messages).toHaveLength(ASSISTANT_MEMORY_MAX_MESSAGES);
    expect(loaded?.messages[0].id).toBe('msg-26');
    expect(loaded?.messages[ASSISTANT_MEMORY_MAX_MESSAGES - 1].id).toBe('msg-65');
  });

  it('3. clearAssistantMemory apaga a conversa persistida', () => {
    const storage = new MemoryStorage();
    saveAssistantMemory({ messages: [makeMsg(1)], assistantMode: 'HELP', selectedAgent: 'AUTO' }, storage);
    expect(loadAssistantMemory(storage)).not.toBeNull();

    expect(clearAssistantMemory(storage)).toBe(true);
    expect(loadAssistantMemory(storage)).toBeNull();
  });

  it('4. Trata JSON corrompido ou storage indisponível sem lançar erro', () => {
    const storage = new MemoryStorage();
    storage.setItem(ASSISTANT_MEMORY_STORAGE_KEY, '{corrupted-json');
    expect(loadAssistantMemory(storage)).toBeNull();
    expect(loadAssistantMemory(null)).toBeNull();
    expect(saveAssistantMemory({ messages: [makeMsg(1)], assistantMode: 'HELP', selectedAgent: 'AUTO' }, null)).toBe(
      false
    );
    expect(clearAssistantMemory(null)).toBe(false);
  });

  it('5. resolveHotmMentionHref remove crases (backticks), mapeia rotas alucinadas (/dashboard/lms) e bloqueia 404', () => {
    expect(resolveHotmMentionHref('`/dashboard/ai-studio`')).toBe('/dashboard/ai-studio');
    expect(resolveHotmMentionHref('**`/dashboard/billing`**')).toBe('/dashboard/billing');
    expect(resolveHotmMentionHref('(/dashboard/agents).')).toBe('/dashboard/agents');
    expect(resolveHotmMentionHref('/dashboard/lms')).toBe('/library');
    expect(resolveHotmMentionHref('/dashboard/credits')).toBe('/dashboard/billing');
    expect(resolveHotmMentionHref('/dashboard/withdrawals')).toBe('/dashboard/finance/withdraw');
    expect(resolveHotmMentionHref('/dashboard/rota-que-nao-existe')).toBeNull();
  });

  it('6. Persiste e limpa collapsedMessageIds (ignorando IDs que já não existem nas mensagens)', () => {
    const storage = new MemoryStorage();
    saveAssistantMemory(
      {
        messages: [makeMsg(1), makeMsg(2), makeMsg(3)],
        assistantMode: 'HELP',
        selectedAgent: 'AUTO',
        collapsedMessageIds: ['msg-1', 'msg-inexistente'],
      },
      storage
    );

    const loaded = loadAssistantMemory(storage);
    expect(loaded?.collapsedMessageIds).toEqual(['msg-1']);
  });
});
