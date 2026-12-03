export interface LogMeta {
  requestId?: string;
  event: string;
  status?: number;
  latencyMs?: number;
  characterId?: string;
  boldness?: string;
  chunksCount?: number;
  errorCode?: string;
  message?: string;
}

/**
 * Structured metadata-only logger.
 * Never pass user messages, system prompts, API keys, or PII into this logger.
 */
export function logInfo(meta: LogMeta): void {
  const payload = {
    ts: new Date().toISOString(),
    level: 'info',
    ...meta,
  };
  console.log(JSON.stringify(payload));
}

export function logWarn(meta: LogMeta): void {
  const payload = {
    ts: new Date().toISOString(),
    level: 'warn',
    ...meta,
  };
  console.warn(JSON.stringify(payload));
}

export function logError(meta: LogMeta): void {
  const payload = {
    ts: new Date().toISOString(),
    level: 'error',
    ...meta,
  };
  console.error(JSON.stringify(payload));
}
