import type { ServerConfig } from './config.js';

export interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export class LlmUpstreamError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    errorCode: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface StreamDeltaChunk {
  choices?: Array<{
    delta?: {
      content?: string | null;
    };
    finish_reason?: string | null;
  }>;
  error?: {
    message?: string;
  };
}

export async function streamChatCompletion(params: {
  config: ServerConfig;
  systemPrompt: string;
  messages: ChatMessageInput[];
  temperature: number;
  abortSignal: AbortSignal;
  onToken: (token: string) => void;
}): Promise<{ chunksCount: number; totalChars: number }> {
  const { config, systemPrompt, messages, temperature, abortSignal, onToken } = params;

  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => {
    timeoutController.abort(new Error('LLM request timeout'));
  }, config.llmTimeoutMs);

  const combinedSignal = AbortSignal.any([abortSignal, timeoutController.signal]);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.llmApiKey) {
      headers.Authorization = `Bearer ${config.llmApiKey}`;
    }

    const response = await fetch(`${config.llmBaseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.llmModel,
        stream: true,
        temperature,
        max_tokens: 700,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages,
        ],
      }),
      signal: combinedSignal,
    });

    if (!response.ok) {
      const retryAfterRaw = response.headers.get('retry-after');
      const retryAfterSeconds = retryAfterRaw ? Number.parseInt(retryAfterRaw, 10) : undefined;

      if (response.status === 401 || response.status === 403) {
        throw new LlmUpstreamError(
          'Ошибка авторизации LLM-провайдера. Проверьте LLM_API_KEY на сервере.',
          502,
          'LLM_AUTH_ERROR'
        );
      }
      if (response.status === 429) {
        throw new LlmUpstreamError(
          'Превышен лимит запросов у LLM-провайдера. Попробуйте чуть позже.',
          429,
          'LLM_RATE_LIMIT',
          Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined
        );
      }
      if (response.status === 404) {
        throw new LlmUpstreamError(
          'Модель или endpoint провайдера не найден. Проверьте LLM_BASE_URL и LLM_MODEL.',
          502,
          'LLM_MODEL_NOT_FOUND'
        );
      }
      throw new LlmUpstreamError(
        `Провайдер вернул ошибку (HTTP ${response.status}).`,
        502,
        'LLM_UPSTREAM_ERROR'
      );
    }

    if (!response.body) {
      throw new LlmUpstreamError(
        'Провайдер вернул пустой поток ответа.',
        502,
        'LLM_EMPTY_RESPONSE'
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let chunksCount = 0;
    let totalChars = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (!trimmed.startsWith('data:')) continue;

        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') {
          return { chunksCount, totalChars };
        }

        let parsed: StreamDeltaChunk;
        try {
          parsed = JSON.parse(dataStr) as StreamDeltaChunk;
        } catch {
          continue;
        }

        if (parsed.error?.message) {
          throw new LlmUpstreamError(
            'Провайдер прервал генерацию ответа.',
            502,
            'LLM_STREAM_ERROR'
          );
        }

        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          chunksCount += 1;
          totalChars += delta.length;
          onToken(delta);
        }
      }
    }

    return { chunksCount, totalChars };
  } catch (err) {
    if (err instanceof LlmUpstreamError) {
      throw err;
    }
    if (timeoutController.signal.aborted) {
      throw new LlmUpstreamError(
        'Таймаут ожидания ответа от LLM-провайдера.',
        504,
        'LLM_TIMEOUT'
      );
    }
    if (abortSignal.aborted) {
      throw new LlmUpstreamError('Генерация остановлена пользователем.', 499, 'CLIENT_ABORTED');
    }
    throw new LlmUpstreamError(
      'Не удалось подключиться к LLM-провайдеру. Проверьте LLM_BASE_URL и доступность сервиса.',
      502,
      'LLM_UNREACHABLE'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
