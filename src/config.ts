/**
 * Configuration Management
 * Handles environment configuration validation and loading
 */

import { Env, WorkerConfig } from './types';

// Configuration validation errors
export class ConfigurationError extends Error {
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

// Default configuration values
const DEFAULTS: WorkerConfig = {
  environment: 'development',
  logLevel: 'info',
  defaultAIProvider: 'anthropic',
  maxConversationHistory: 20,
  maxMessageLength: 4000,
  rateLimitMessagesPerMinute: 10,
  rateLimitRequestsPerHour: 50,
  sessionTTLSeconds: 3600,
};

// Parse environment to WorkerConfig
export function loadConfig(env: Env): WorkerConfig {
  const errors: string[] = [];

  const environment = validateEnvironment(env.ENVIRONMENT, errors);
  const logLevel = validateLogLevel(env.LOG_LEVEL, errors);
  const defaultAIProvider = validateAIProvider(env.DEFAULT_AI_PROVIDER, errors);
  const maxConversationHistory = validatePositiveInt(
    env.MAX_CONVERSATION_HISTORY,
    'MAX_CONVERSATION_HISTORY',
    DEFAULTS.maxConversationHistory,
    errors
  );
  const maxMessageLength = validatePositiveInt(
    env.MAX_MESSAGE_LENGTH,
    'MAX_MESSAGE_LENGTH',
    DEFAULTS.maxMessageLength,
    errors
  );
  const rateLimitMessagesPerMinute = validatePositiveInt(
    env.RATE_LIMIT_MESSAGES_PER_MINUTE,
    'RATE_LIMIT_MESSAGES_PER_MINUTE',
    DEFAULTS.rateLimitMessagesPerMinute,
    errors
  );
  const rateLimitRequestsPerHour = validatePositiveInt(
    env.RATE_LIMIT_REQUESTS_PER_HOUR,
    'RATE_LIMIT_REQUESTS_PER_HOUR',
    DEFAULTS.rateLimitRequestsPerHour,
    errors
  );
  const sessionTTLSeconds = validatePositiveInt(
    env.SESSION_TTL_SECONDS,
    'SESSION_TTL_SECONDS',
    DEFAULTS.sessionTTLSeconds,
    errors
  );

  // Log warnings but don't fail on missing API keys (will fail at runtime if needed)
  if (!env.ANTHROPIC_API_KEY && defaultAIProvider === 'anthropic') {
    console.warn('Warning: ANTHROPIC_API_KEY is not set but anthropic is the default provider');
  }
  if (!env.OPENAI_API_KEY && defaultAIProvider === 'openai') {
    console.warn('Warning: OPENAI_API_KEY is not set but openai is the default provider');
  }

  // Log any validation errors as warnings
  if (errors.length > 0) {
    console.warn('Configuration warnings:', errors);
  }

  return {
    environment,
    logLevel,
    defaultAIProvider,
    maxConversationHistory,
    maxMessageLength,
    rateLimitMessagesPerMinute,
    rateLimitRequestsPerHour,
    sessionTTLSeconds,
  };
}

// Validate configuration on startup
export function validateConfig(env: Env): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Check KV namespace
  if (!env.SESSIONS) {
    errors.push('SESSIONS KV namespace is not bound');
  }

  // Check required secrets for default provider
  const provider = env.DEFAULT_AI_PROVIDER || 'anthropic';
  if (provider === 'anthropic' && !env.ANTHROPIC_API_KEY) {
    errors.push('ANTHROPIC_API_KEY secret is required when using anthropic provider');
  }
  if (provider === 'openai' && !env.OPENAI_API_KEY) {
    errors.push('OPENAI_API_KEY secret is required when using openai provider');
  }

  // Check encryption key format if provided
  if (env.ENCRYPTION_KEY && !/^[a-fA-F0-9]{64}$/.test(env.ENCRYPTION_KEY)) {
    errors.push('ENCRYPTION_KEY must be a 32-byte hex string (64 characters)');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// Helper validators
function validateEnvironment(
  value: string | undefined,
  errors: string[]
): WorkerConfig['environment'] {
  const valid = ['development', 'staging', 'production'] as const;
  if (!value || !valid.includes(value as WorkerConfig['environment'])) {
    errors.push(`Invalid ENVIRONMENT: ${value}, using default: ${DEFAULTS.environment}`);
    return DEFAULTS.environment;
  }
  return value as WorkerConfig['environment'];
}

function validateLogLevel(
  value: string | undefined,
  errors: string[]
): WorkerConfig['logLevel'] {
  const valid = ['debug', 'info', 'warn', 'error'] as const;
  if (!value || !valid.includes(value as WorkerConfig['logLevel'])) {
    errors.push(`Invalid LOG_LEVEL: ${value}, using default: ${DEFAULTS.logLevel}`);
    return DEFAULTS.logLevel;
  }
  return value as WorkerConfig['logLevel'];
}

function validateAIProvider(
  value: string | undefined,
  errors: string[]
): WorkerConfig['defaultAIProvider'] {
  const valid = ['anthropic', 'openai'] as const;
  if (!value || !valid.includes(value as WorkerConfig['defaultAIProvider'])) {
    errors.push(`Invalid DEFAULT_AI_PROVIDER: ${value}, using default: ${DEFAULTS.defaultAIProvider}`);
    return DEFAULTS.defaultAIProvider;
  }
  return value as WorkerConfig['defaultAIProvider'];
}

function validatePositiveInt(
  value: string | undefined,
  field: string,
  defaultValue: number,
  errors: string[]
): number {
  if (!value) {
    return defaultValue;
  }
  const parsed = parseInt(value, 10);
  if (isNaN(parsed) || parsed <= 0) {
    errors.push(`Invalid ${field}: ${value}, using default: ${defaultValue}`);
    return defaultValue;
  }
  return parsed;
}

// Get system prompt for AI providers
export function getSystemPrompt(): string {
  return `You are ClawdBot, a helpful AI assistant. You provide concise, accurate, and helpful responses to user queries. 

Guidelines:
- Be friendly and professional
- Provide accurate information
- If you're not sure about something, say so
- Keep responses focused and relevant
- Respect user privacy and don't ask for sensitive information`;
}

// Application version (can be updated during deployment)
export const APP_VERSION = '1.0.0';
