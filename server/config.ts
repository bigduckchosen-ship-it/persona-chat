import dotenv from 'dotenv';

dotenv.config();

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  corsOrigins: string[];
  llmBaseUrl: string;
  llmApiKey: string;
  llmModel: string;
  llmTimeoutMs: number;
  nsfwProviderAllowed: boolean;
  moderationApiEnabled: boolean;
  moderationBaseUrl: string;
  moderationApiKey: string;
  moderationModel: string;
}

function parseBool(value: string | undefined, fallback = false): boolean {
  if (value === undefined) return fallback;
  return value.trim().toLowerCase() === 'true';
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function loadConfig(): ServerConfig {
  const llmBaseUrl = stripTrailingSlash(
    process.env.LLM_BASE_URL?.trim() || 'http://127.0.0.1:11434/v1'
  );
  const llmApiKey = process.env.LLM_API_KEY?.trim() || '';
  const moderationBaseUrl = stripTrailingSlash(
    process.env.MODERATION_BASE_URL?.trim() || llmBaseUrl
  );
  const moderationApiKey =
    process.env.MODERATION_API_KEY?.trim() || llmApiKey;

  const corsRaw = process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173';
  const corsOrigins = corsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const parsedPort = Number.parseInt(process.env.PORT || '3001', 10);
  const parsedTimeout = Number.parseInt(process.env.LLM_TIMEOUT_MS || '60000', 10);

  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001,
    nodeEnv: process.env.NODE_ENV?.trim() || 'development',
    corsOrigins,
    llmBaseUrl,
    llmApiKey,
    llmModel: process.env.LLM_MODEL?.trim() || 'dolphin-llama3:8b',
    llmTimeoutMs:
      Number.isFinite(parsedTimeout) && parsedTimeout >= 5000 ? parsedTimeout : 60000,
    nsfwProviderAllowed: parseBool(process.env.NSFW_PROVIDER_ALLOWED, false),
    moderationApiEnabled: parseBool(process.env.MODERATION_API_ENABLED, false),
    moderationBaseUrl,
    moderationApiKey,
    moderationModel:
      process.env.MODERATION_MODEL?.trim() || 'omni-moderation-latest',
  };
}
