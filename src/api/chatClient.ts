import type { BoldnessLevel, ChatErrorInfo, ChatMessage, ServerHealth } from '../types/chat';

export async function fetchServerHealth(): Promise<ServerHealth | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as ServerHealth;
  } catch {
    return null;
  }
}

interface StreamChatParams {
  characterId: string;
  systemPrompt: string;
  boldness: BoldnessLevel;
  ageConfirmed: boolean;
  messages: ChatMessage[];
  signal: AbortSignal;
  onToken: (token: string) => void;
  onMeta?: (meta: { nsfwAllowed: boolean; temperature: number }) => void;
}

export class ChatStreamException extends Error {
  public readonly info: ChatErrorInfo;

  constructor(info: ChatErrorInfo) {
    super(info.message);
    this.info = info;
  }
}

export async function streamPersonaReply(params: StreamChatParams): Promise<void> {
  const {
    characterId,
    systemPrompt,
    boldness,
    ageConfirmed,
    messages,
    signal,
    onToken,
    onMeta,
  } = params;

  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        characterId,
        systemPrompt,
        boldness,
        ageConfirmed,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) {
      return;
    }
    throw new ChatStreamException({
      code: 'NETWORK_ERROR',
      message:
        err instanceof Error && err.message
          ? `Ошибка сети: ${err.message}`
          : 'Сервер недоступен. Проверьте, запущен ли backend-прокси.',
      canRetry: true,
    });
  }

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok || !contentType.includes('text/event-stream')) {
    let errorPayload: { error?: { code?: string; message?: string } } | null = null;
    try {
      errorPayload = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
    } catch {
      errorPayload = null;
    }

    const code = errorPayload?.error?.code || `HTTP_${response.status}`;
    const message =
      errorPayload?.error?.message ||
      (response.status === 429
        ? 'Слишком много запросов. Подождите немного и повторите.'
        : `Ошибка сервера (HTTP ${response.status}).`);

    throw new ChatStreamException({
      code,
      message,
      canRetry: response.status >= 500 || response.status === 429,
    });
  }

  if (!response.body) {
    throw new ChatStreamException({
      code: 'EMPTY_STREAM',
      message: 'Сервер вернул пустой поток.',
      canRetry: true,
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = 'message';
  let receivedTokens = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        currentEvent = 'message';
        const dataLines: string[] = [];

        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }

        if (dataLines.length === 0) continue;
        const rawData = dataLines.join('\n');

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawData) as Record<string, unknown>;
        } catch {
          continue;
        }

        if (currentEvent === 'meta' && onMeta) {
          onMeta({
            nsfwAllowed: Boolean(parsed.nsfwAllowed),
            temperature:
              typeof parsed.temperature === 'number' ? parsed.temperature : 0.85,
          });
        } else if (currentEvent === 'token') {
          const token = typeof parsed.token === 'string' ? parsed.token : '';
          if (token) {
            receivedTokens = true;
            onToken(token);
          }
        } else if (currentEvent === 'error') {
          const code =
            typeof parsed.code === 'string' ? parsed.code : 'STREAM_ERROR';
          const message =
            typeof parsed.message === 'string'
              ? parsed.message
              : 'Ошибка генерации ответа.';
          const retryAfterSeconds =
            typeof parsed.retryAfterSeconds === 'number'
              ? parsed.retryAfterSeconds
              : undefined;

          throw new ChatStreamException({
            code,
            message,
            retryAfterSeconds,
            canRetry:
              code !== 'MODERATION_BLOCKED' &&
              code !== 'PROMPT_LEAK_PREVENTED' &&
              code !== 'AGE_GATE_REQUIRED',
          });
        } else if (currentEvent === 'done') {
          if (!receivedTokens) {
            throw new ChatStreamException({
              code: 'LLM_EMPTY_RESPONSE',
              message: 'Персонаж промолчал (пустой ответ от модели). Попробуйте снова.',
              canRetry: true,
            });
          }
          return;
        }
      }
    }
  } catch (err) {
    if (signal.aborted) {
      return;
    }
    if (err instanceof ChatStreamException) {
      throw err;
    }
    throw new ChatStreamException({
      code: 'STREAM_INTERRUPTED',
      message: 'Соединение прервано во время ответа. Попробуйте ещё раз.',
      canRetry: true,
    });
  }
}
