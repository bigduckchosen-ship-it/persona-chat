import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { loadConfig } from './config.js';
import { buildSystemPrompt, normalizeBoldness } from './guardrails.js';
import { LlmUpstreamError, streamChatCompletion, type ChatMessageInput } from './llm.js';
import { logError, logInfo, logWarn } from './logger.js';
import {
  checkLocalInputModeration,
  checkOutputSafety,
  checkProviderModeration,
} from './moderation.js';

const config = loadConfig();
const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  })
);

app.use(express.json({ limit: '128kb' }));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Слишком много запросов. Подождите минуту перед следующим сообщением.',
      },
    });
  },
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    nsfwAllowed: config.nsfwProviderAllowed,
    modelConfigured: Boolean(config.llmModel && config.llmBaseUrl),
    apiKeyConfigured:
      Boolean(config.llmApiKey) &&
      config.llmApiKey !== 'replace_with_your_server_side_api_key',
    model: config.llmModel,
    moderationApiEnabled: config.moderationApiEnabled,
  });
});

interface ChatRequestBody {
  characterId?: unknown;
  systemPrompt?: unknown;
  boldness?: unknown;
  ageConfirmed?: unknown;
  messages?: unknown;
}

function sanitizeMessages(raw: unknown): ChatMessageInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const trimmed = raw.slice(-24);
  const result: ChatMessageInput[] = [];

  for (const item of trimmed) {
    if (!item || typeof item !== 'object') return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      return null;
    }
    const cleanContent = content.trim();
    if (!cleanContent || cleanContent.length > 4000) {
      return null;
    }
    result.push({ role, content: cleanContent });
  }

  const last = result[result.length - 1];
  if (!last || last.role !== 'user') {
    return null;
  }

  return result;
}

function writeSseEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

app.post('/api/chat', chatLimiter, async (req: Request, res: Response) => {
  const requestId = crypto.randomUUID().slice(0, 8);
  const startedAt = Date.now();
  const body = req.body as ChatRequestBody;

  if (body.ageConfirmed !== true) {
    logWarn({ requestId, event: 'chat_rejected_age_gate', status: 403 });
    res.status(403).json({
      error: {
        code: 'AGE_GATE_REQUIRED',
        message: 'Необходимо подтвердить возраст 18+ и принять дисклеймер.',
      },
    });
    return;
  }

  const messages = sanitizeMessages(body.messages);
  if (!messages) {
    logWarn({ requestId, event: 'chat_invalid_payload', status: 400 });
    res.status(400).json({
      error: {
        code: 'INVALID_PAYLOAD',
        message: 'Некорректный формат истории сообщений.',
      },
    });
    return;
  }

  const characterId =
    typeof body.characterId === 'string'
      ? body.characterId.slice(0, 64)
      : 'unknown';
  const customPrompt =
    typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
  const boldness = normalizeBoldness(body.boldness);

  // Incoming moderation: check custom system prompt and latest user message
  const latestUserMessage = messages[messages.length - 1].content;
  const localPromptCheck = checkLocalInputModeration(customPrompt);
  if (!localPromptCheck.allowed) {
    logWarn({
      requestId,
      event: 'moderation_blocked_prompt',
      characterId,
      boldness,
      status: 422,
      errorCode: localPromptCheck.code,
    });
    res.status(422).json({
      error: {
        code: localPromptCheck.code || 'MODERATION_BLOCKED',
        message: localPromptCheck.reason || 'Описание персонажа нарушает правила сервиса.',
      },
    });
    return;
  }

  const localInputCheck = checkLocalInputModeration(latestUserMessage);
  if (!localInputCheck.allowed) {
    logWarn({
      requestId,
      event: 'moderation_blocked_input',
      characterId,
      boldness,
      status: 422,
      errorCode: localInputCheck.code,
    });
    res.status(422).json({
      error: {
        code: localInputCheck.code || 'MODERATION_BLOCKED',
        message: localInputCheck.reason || 'Сообщение нарушает правила безопасности.',
      },
    });
    return;
  }

  const providerInputCheck = await checkProviderModeration(
    latestUserMessage,
    config
  );
  if (!providerInputCheck.allowed) {
    logWarn({
      requestId,
      event: 'provider_moderation_blocked',
      characterId,
      boldness,
      status: 422,
      errorCode: providerInputCheck.code,
    });
    res.status(422).json({
      error: {
        code: providerInputCheck.code || 'MODERATION_BLOCKED',
        message:
          providerInputCheck.reason ||
          'Сообщение отклонено модерацией провайдера.',
      },
    });
    return;
  }

  const { systemPrompt, temperature } = buildSystemPrompt({
    customPrompt,
    boldness,
    nsfwProviderAllowed: config.nsfwProviderAllowed,
  });

  // Switch to SSE stream
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const clientAbortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      clientAbortController.abort();
    }
  });

  writeSseEvent(res, 'meta', {
    requestId,
    nsfwAllowed: config.nsfwProviderAllowed,
    temperature,
  });

  let accumulated = '';
  let safetyAborted = false;

  try {
    const { chunksCount, totalChars } = await streamChatCompletion({
      config,
      systemPrompt,
      messages,
      temperature,
      abortSignal: clientAbortController.signal,
      onToken: (token) => {
        if (safetyAborted) return;
        accumulated += token;
        const outputCheck = checkOutputSafety(accumulated);
        if (!outputCheck.allowed) {
          safetyAborted = true;
          clientAbortController.abort();
          writeSseEvent(res, 'error', {
            code: outputCheck.code || 'MODERATION_BLOCKED',
            message:
              outputCheck.reason || 'Ответ остановлен фильтром безопасности.',
          });
          return;
        }
        writeSseEvent(res, 'token', { token });
      },
    });

    if (safetyAborted) {
      logWarn({
        requestId,
        event: 'output_moderation_aborted',
        characterId,
        boldness,
        chunksCount,
        latencyMs: Date.now() - startedAt,
      });
      res.end();
      return;
    }

    if (totalChars === 0 || accumulated.trim().length === 0) {
      logWarn({
        requestId,
        event: 'llm_empty_response',
        characterId,
        boldness,
        latencyMs: Date.now() - startedAt,
        errorCode: 'LLM_EMPTY_RESPONSE',
      });
      writeSseEvent(res, 'error', {
        code: 'LLM_EMPTY_RESPONSE',
        message: 'Модель вернула пустой ответ. Попробуйте переформулировать или повторить запрос.',
      });
      res.end();
      return;
    }

    writeSseEvent(res, 'done', { chunksCount });
    logInfo({
      requestId,
      event: 'chat_completed',
      status: 200,
      characterId,
      boldness,
      chunksCount,
      latencyMs: Date.now() - startedAt,
    });
    res.end();
  } catch (err) {
    if (safetyAborted || clientAbortController.signal.aborted) {
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    const upstreamErr =
      err instanceof LlmUpstreamError
        ? err
        : new LlmUpstreamError('Внутренняя ошибка сервера.', 500, 'INTERNAL_ERROR');

    logError({
      requestId,
      event: 'chat_failed',
      status: upstreamErr.statusCode,
      characterId,
      boldness,
      errorCode: upstreamErr.errorCode,
      latencyMs: Date.now() - startedAt,
    });

    if (!res.writableEnded) {
      writeSseEvent(res, 'error', {
        code: upstreamErr.errorCode,
        message: upstreamErr.message,
        retryAfterSeconds: upstreamErr.retryAfterSeconds,
      });
      res.end();
    }
  }
});

// Serve static frontend build in production
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
if (config.nodeEnv === 'production' && fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(config.port, () => {
  logInfo({
    event: 'server_started',
    status: 200,
    message: `Listening on port ${config.port} (nsfwProviderAllowed=${config.nsfwProviderAllowed})`,
  });
});
