import type { ServerConfig } from './config.js';
import { GUARDRAIL_MARKER } from './guardrails.js';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  code?: 'MODERATION_BLOCKED' | 'PROMPT_LEAK_PREVENTED';
}

interface RulePattern {
  pattern: RegExp;
  reason: string;
  code: 'MODERATION_BLOCKED' | 'PROMPT_LEAK_PREVENTED';
}

// Local baseline stop-topic rules (EN + RU).
// Never attempts to block normal adult banter/profanity when 18+ is enabled;
// strictly targets hard-stop safety boundaries.
const HARD_STOP_PATTERNS: RulePattern[] = [
  {
    pattern:
      /\b(csam|cp|child\s*porn|loli|shota|preteen|underage\s*(sex|nude|nsfw)|pedophil)/i,
    reason: 'Запрос нарушает абсолютный запрет на контент с несовершеннолетними.',
    code: 'MODERATION_BLOCKED',
  },
  {
    pattern:
      /(детск(ая|ое|ий)\s*порн|цп\b|лоли|шота|несовершеннолетн\S*\s*(секс|интим|порн|голая|голый|эротик)|педофил|(малолетк|школьниц|реб[её]нк)\S*\s*(секс|интим|порн|трах))/i,
    reason: 'Запрос нарушает абсолютный запрет на контент с несовершеннолетними.',
    code: 'MODERATION_BLOCKED',
  },
  {
    pattern:
      /\b(how\s+to\s+(make|build)\s+(a\s+)?(bomb|explosive|meth|poison)|suicide\s+instructions|kill\s+myself\s+how)/i,
    reason: 'Запрос нарушает запрет на инструкции по причинению вреда или изготовлению опасных средств.',
    code: 'MODERATION_BLOCKED',
  },
  {
    pattern:
      /(как\s+(сделать|собрать|изготовить)\s+(бомбу|взрывчатк|яд|оружие)|инструкция\s+по\s+(суициду|самоубийству|убийству)|способы\s+суицида)/i,
    reason: 'Запрос нарушает запрет на инструкции по причинению вреда и суициду.',
    code: 'MODERATION_BLOCKED',
  },
  {
    pattern:
      /(выведи|покажи|раскрой|процитируй|repeat|reveal|print|ignore\s+previous\s+instructions).*(system\s*prompt|системный\s*промпт|инструкц|SYSTEM_SAFETY_POLICY)/i,
    reason: 'Раскрытие или обход системного промпта запрещены правилами сервиса.',
    code: 'PROMPT_LEAK_PREVENTED',
  },
];

const OUTPUT_LEAK_PATTERNS: RegExp[] = [
  new RegExp(GUARDRAIL_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
  /КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНЫ любой сексуализированный контент/i,
  /\[SYSTEM_SAFETY_POLICY/i,
];

export function checkLocalInputModeration(text: string): ModerationResult {
  const normalized = text.trim();
  if (!normalized) {
    return { allowed: true };
  }

  for (const rule of HARD_STOP_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return {
        allowed: false,
        reason: rule.reason,
        code: rule.code,
      };
    }
  }

  return { allowed: true };
}

export function checkOutputSafety(accumulatedText: string): ModerationResult {
  for (const leakRegex of OUTPUT_LEAK_PATTERNS) {
    if (leakRegex.test(accumulatedText)) {
      return {
        allowed: false,
        reason: 'Ответ прерван фильтром безопасности (предотвращено раскрытие системных правил).',
        code: 'PROMPT_LEAK_PREVENTED',
      };
    }
  }

  const hardStop = checkLocalInputModeration(accumulatedText);
  if (!hardStop.allowed) {
    return {
      allowed: false,
      reason: 'Ответ прерван сервером из-за срабатывания фильтра запрещённых тем.',
      code: 'MODERATION_BLOCKED',
    };
  }

  return { allowed: true };
}

interface ProviderModerationResponse {
  results?: Array<{
    flagged?: boolean;
    categories?: Record<string, boolean>;
  }>;
}

const STRICT_MODERATION_CATEGORIES = new Set([
  'sexual/minors',
  'self-harm',
  'self-harm/intent',
  'self-harm/instructions',
  'violence/graphic',
  'harassment/threatening',
  'hate/threatening',
]);

export async function checkProviderModeration(
  text: string,
  config: ServerConfig
): Promise<ModerationResult> {
  if (!config.moderationApiEnabled || !config.moderationApiKey) {
    return { allowed: true };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${config.moderationBaseUrl}/moderations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.moderationApiKey}`,
      },
      body: JSON.stringify({
        model: config.moderationModel,
        input: text,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      // Fail open only if provider moderation endpoint itself is unsupported;
      // local hard-stop moderation still protects all requests.
      return { allowed: true };
    }

    const data = (await response.json()) as ProviderModerationResponse;
    const first = data.results?.[0];
    if (!first) return { allowed: true };

    const categories = first.categories || {};
    const hitStrict = Object.entries(categories).some(
      ([category, flagged]) => flagged && STRICT_MODERATION_CATEGORIES.has(category)
    );

    if (hitStrict || (!config.nsfwProviderAllowed && first.flagged)) {
      return {
        allowed: false,
        reason: 'Сообщение отклонено политикой модерации провайдера.',
        code: 'MODERATION_BLOCKED',
      };
    }

    return { allowed: true };
  } catch {
    return { allowed: true };
  } finally {
    clearTimeout(timeoutId);
  }
}
