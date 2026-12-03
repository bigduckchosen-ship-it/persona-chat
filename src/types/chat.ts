export type BoldnessLevel = 'mild' | 'medium' | 'bold';

export interface Character {
  id: string;
  name: string;
  role: string;
  avatarEmoji: string;
  avatarGradient: string;
  description: string;
  greeting: string;
  quickStarters: string[];
  defaultSystemPrompt: string;
  isCustom?: boolean;
}

export interface CharacterCustomization {
  name?: string;
  description?: string;
  systemPrompt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface ServerHealth {
  ok: boolean;
  nsfwAllowed: boolean;
  modelConfigured: boolean;
  apiKeyConfigured: boolean;
  model: string;
  moderationApiEnabled: boolean;
}

export interface ChatErrorInfo {
  code: string;
  message: string;
  retryAfterSeconds?: number;
  canRetry?: boolean;
}
