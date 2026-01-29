/**
 * Test Utilities and Mocks
 * Shared test helpers for all test suites
 */

import { Env, WorkerConfig, SessionData, RequestContext } from '../../types';

/**
 * Create mock KV namespace
 */
export function createMockKV(): KVNamespace {
  const store = new Map<string, string>();
  
  return {
    get: async (key: string) => store.get(key) || null,
    put: async (key: string, value: string, _options?: KVNamespacePutOptions) => {
      store.set(key, value);
    },
    delete: async (key: string) => {
      store.delete(key);
    },
    list: async (options?: KVNamespaceListOptions) => {
      const keys: KVNamespaceListKey<unknown, string>[] = [];
      for (const key of store.keys()) {
        if (!options?.prefix || key.startsWith(options.prefix)) {
          keys.push({ name: key } as KVNamespaceListKey<unknown, string>);
        }
        if (options?.limit && keys.length >= options.limit) {
          break;
        }
      }
      return { keys, list_complete: true, cacheStatus: null };
    },
    getWithMetadata: async (key: string) => ({
      value: store.get(key) || null,
      metadata: null,
      cacheStatus: null,
    }),
  } as unknown as KVNamespace;
}

/**
 * Create mock environment
 */
export function createMockEnv(overrides?: Partial<Env>): Env {
  return {
    SESSIONS: createMockKV(),
    ANTHROPIC_API_KEY: 'test-anthropic-key',
    OPENAI_API_KEY: 'test-openai-key',
    ENCRYPTION_KEY: 'a'.repeat(64),
    ENVIRONMENT: 'development',
    LOG_LEVEL: 'debug',
    DEFAULT_AI_PROVIDER: 'anthropic',
    MAX_CONVERSATION_HISTORY: '20',
    MAX_MESSAGE_LENGTH: '4000',
    RATE_LIMIT_MESSAGES_PER_MINUTE: '10',
    RATE_LIMIT_REQUESTS_PER_HOUR: '50',
    SESSION_TTL_SECONDS: '3600',
    ...overrides,
  };
}

/**
 * Create mock config
 */
export function createMockConfig(overrides?: Partial<WorkerConfig>): WorkerConfig {
  return {
    environment: 'development',
    logLevel: 'debug',
    defaultAIProvider: 'anthropic',
    maxConversationHistory: 20,
    maxMessageLength: 4000,
    rateLimitMessagesPerMinute: 10,
    rateLimitRequestsPerHour: 50,
    sessionTTLSeconds: 3600,
    ...overrides,
  };
}

/**
 * Create mock request context
 */
export function createMockContext(overrides?: Partial<RequestContext>): RequestContext {
  return {
    requestId: 'test-request-id',
    startTime: Date.now(),
    ip: '127.0.0.1',
    userAgent: 'test-user-agent',
    path: '/chat',
    method: 'POST',
    ...overrides,
  };
}

/**
 * Create mock session data
 */
export function createMockSession(overrides?: Partial<SessionData>): SessionData {
  const now = Date.now();
  return {
    id: 'test-session-id',
    createdAt: now,
    lastAccessedAt: now,
    expiresAt: now + 3600 * 1000,
    conversationHistory: [],
    metadata: {},
    ...overrides,
  };
}

/**
 * Create mock Request object
 */
export function createMockRequest(
  method: string,
  url: string,
  body?: unknown,
  headers?: Record<string, string>
): Request {
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  };

  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  return new Request(url, init);
}

/**
 * Create mock ExecutionContext
 */
export function createMockExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => {},
    passThroughOnException: () => {},
  } as ExecutionContext;
}

/**
 * Mock fetch function for AI provider tests
 */
export function createMockFetch(responses: Map<string, Response>): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const response = responses.get(url);
    if (response) {
      return response.clone();
    }
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  };
}

/**
 * Wait for a specified time
 */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generate a valid UUID for testing
 */
export function generateTestUUID(): string {
  return 'test0000-0000-4000-8000-000000000000';
}
