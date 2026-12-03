import type {
  BoldnessLevel,
  Character,
  CharacterCustomization,
  ChatMessage,
} from '../types/chat';

const KEYS = {
  ageGate: 'nocturne_age_gate_v1',
  boldness: 'nocturne_boldness_v1',
  customizations: 'nocturne_character_customizations_v1',
  histories: 'nocturne_chat_histories_v1',
} as const;

interface AgeGateRecord {
  accepted: boolean;
  acceptedAt: number;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAgeConfirmed(): boolean {
  const record = safeReadJson<AgeGateRecord | null>(KEYS.ageGate, null);
  return Boolean(record?.accepted);
}

export function saveAgeConfirmed(accepted: boolean): void {
  if (!accepted) {
    try {
      window.localStorage.removeItem(KEYS.ageGate);
    } catch {
      // Ignore
    }
    return;
  }
  safeWriteJson(KEYS.ageGate, {
    accepted: true,
    acceptedAt: Date.now(),
  } satisfies AgeGateRecord);
}

export function loadBoldness(): BoldnessLevel {
  const saved = safeReadJson<string>(KEYS.boldness, 'medium');
  if (saved === 'mild' || saved === 'medium' || saved === 'bold') {
    return saved;
  }
  return 'medium';
}

export function saveBoldness(level: BoldnessLevel): void {
  safeWriteJson(KEYS.boldness, level);
}

export function loadCustomizations(): Record<string, CharacterCustomization> {
  return safeReadJson<Record<string, CharacterCustomization>>(KEYS.customizations, {});
}

export function saveCustomization(
  characterId: string,
  customization: CharacterCustomization | null
): Record<string, CharacterCustomization> {
  const current = loadCustomizations();
  if (customization === null) {
    delete current[characterId];
  } else {
    current[characterId] = customization;
  }
  safeWriteJson(KEYS.customizations, current);
  return current;
}

export function applyCustomization(
  character: Character,
  customizations: Record<string, CharacterCustomization>
): Character & { systemPrompt: string; isCustomized: boolean } {
  const custom = customizations[character.id];
  if (!custom) {
    return {
      ...character,
      systemPrompt: character.defaultSystemPrompt,
      isCustomized: false,
    };
  }
  return {
    ...character,
    name: custom.name?.trim() || character.name,
    description: custom.description?.trim() || character.description,
    systemPrompt: custom.systemPrompt,
    isCustomized: true,
  };
}

export function loadChatHistories(): Record<string, ChatMessage[]> {
  return safeReadJson<Record<string, ChatMessage[]>>(KEYS.histories, {});
}

export function saveCharacterHistory(
  characterId: string,
  messages: ChatMessage[]
): Record<string, ChatMessage[]> {
  const all = loadChatHistories();
  if (messages.length === 0) {
    delete all[characterId];
  } else {
    // Cap persisted history per character to keep localStorage fast
    all[characterId] = messages.slice(-100);
  }
  safeWriteJson(KEYS.histories, all);
  return all;
}
