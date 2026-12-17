export interface PersistedConfirmationCardData {
  confirmationId: string;
  agentId: string;
  actionType: string;
  previewSummary: string;
  effects: string[];
  expiresAt: string;
  status: 'PENDING' | 'EXECUTED' | 'REJECTED' | 'FAILED';
  result?: Record<string, unknown>;
  error?: string;
}

export interface PersistedChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  mode?: 'GROQ_AI' | 'LOCAL_FALLBACK' | 'PREPARE' | 'EXECUTE_PREVIEW';
  routedAgentId?: string;
  confirmation?: PersistedConfirmationCardData;
  actionLinks?: Array<{ label: string; href: string }>;
  suggestedFollowUps?: string[];
  timestamp: string;
}

export type AssistantMemoryMode = 'HELP' | 'PREPARE' | 'EXECUTE';

export interface AssistantMemorySnapshot {
  version: 1;
  messages: PersistedChatMessage[];
  assistantMode: AssistantMemoryMode;
  selectedAgent: string;
  collapsedMessageIds: string[];
  updatedAt: number;
}

export const ASSISTANT_MEMORY_STORAGE_KEY = 'hotm_assistant_memory_v1';
export const ASSISTANT_MEMORY_MAX_MESSAGES = 40;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidMessage(value: unknown): value is PersistedChatMessage {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    (r.sender === 'user' || r.sender === 'assistant') &&
    typeof r.text === 'string' &&
    typeof r.timestamp === 'string'
  );
}

function isValidMode(value: unknown): value is AssistantMemoryMode {
  return value === 'HELP' || value === 'PREPARE' || value === 'EXECUTE';
}

export function loadAssistantMemory(customStorage?: StorageLike | null): AssistantMemorySnapshot | null {
  const storage = resolveStorage(customStorage);
  if (!storage) return null;

  try {
    const raw = storage.getItem(ASSISTANT_MEMORY_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<AssistantMemorySnapshot>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.messages)) {
      return null;
    }

    const validMessages = parsed.messages.filter(isValidMessage).slice(-ASSISTANT_MEMORY_MAX_MESSAGES);
    if (validMessages.length === 0) return null;

    const validIdSet = new Set(validMessages.map((m) => m.id));
    const collapsedMessageIds = Array.isArray(parsed.collapsedMessageIds)
      ? parsed.collapsedMessageIds.filter((id): id is string => typeof id === 'string' && validIdSet.has(id))
      : [];

    return {
      version: 1,
      messages: validMessages,
      assistantMode: isValidMode(parsed.assistantMode) ? parsed.assistantMode : 'HELP',
      selectedAgent: typeof parsed.selectedAgent === 'string' && parsed.selectedAgent.trim() ? parsed.selectedAgent : 'AUTO',
      collapsedMessageIds,
      updatedAt: typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveAssistantMemory(
  params: {
    messages: PersistedChatMessage[];
    assistantMode: AssistantMemoryMode;
    selectedAgent: string;
    collapsedMessageIds?: string[];
  },
  customStorage?: StorageLike | null
): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;

  const trimmedMessages = params.messages.filter(isValidMessage).slice(-ASSISTANT_MEMORY_MAX_MESSAGES);
  const validIdSet = new Set(trimmedMessages.map((m) => m.id));
  const collapsedMessageIds = Array.isArray(params.collapsedMessageIds)
    ? params.collapsedMessageIds.filter((id) => validIdSet.has(id))
    : [];

  const snapshot: AssistantMemorySnapshot = {
    version: 1,
    messages: trimmedMessages,
    assistantMode: isValidMode(params.assistantMode) ? params.assistantMode : 'HELP',
    selectedAgent: params.selectedAgent || 'AUTO',
    collapsedMessageIds,
    updatedAt: Date.now(),
  };

  try {
    storage.setItem(ASSISTANT_MEMORY_STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    // Fallback se quota exceder: guardar apenas as últimas 10 mensagens
    try {
      storage.setItem(
        ASSISTANT_MEMORY_STORAGE_KEY,
        JSON.stringify({ ...snapshot, messages: trimmedMessages.slice(-10) })
      );
      return true;
    } catch {
      return false;
    }
  }
}

export function clearAssistantMemory(customStorage?: StorageLike | null): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;

  try {
    storage.removeItem(ASSISTANT_MEMORY_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
