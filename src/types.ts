/**
 * ClawdBot Type Definitions
 * Core interfaces for the application
 */

// Environment bindings for Cloudflare Workers
export interface Env {
  // KV namespace for session storage
  SESSIONS: KVNamespace;
  
  // AI Provider API Keys (secrets)
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ENCRYPTION_KEY?: string;
  
  // Configuration variables
  ENVIRONMENT: string;
  LOG_LEVEL: string;
  DEFAULT_AI_PROVIDER: string;
  MAX_CONVERSATION_HISTORY: string;
  MAX_MESSAGE_LENGTH: string;
  RATE_LIMIT_MESSAGES_PER_MINUTE: string;
  RATE_LIMIT_REQUESTS_PER_HOUR: string;
  SESSION_TTL_SECONDS: string;
}

// Worker configuration interface for type-safe access
export interface WorkerConfig {
  environment: 'development' | 'staging' | 'production';
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  defaultAIProvider: 'anthropic' | 'openai';
  maxConversationHistory: number;
  maxMessageLength: number;
  rateLimitMessagesPerMinute: number;
  rateLimitRequestsPerHour: number;
  sessionTTLSeconds: number;
}

// Chat message structure
export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

// Chat request payload
export interface ChatRequest {
  message: string;
  sessionId?: string;
  provider?: 'anthropic' | 'openai';
}

// Chat response structure
export interface ChatResponse {
  success: boolean;
  sessionId: string;
  response: string;
  timestamp: number;
  metadata?: {
    provider: string;
    model: string;
    tokensUsed?: number;
    responseTimeMs: number;
  };
}

// Session data structure
export interface SessionData {
  id: string;
  createdAt: number;
  lastAccessedAt: number;
  expiresAt: number;
  conversationHistory: ChatMessage[];
  metadata: {
    userAgent?: string;
    ipHash?: string;
  };
}

// Encrypted session data for KV storage
export interface EncryptedSessionData {
  iv: string;
  data: string;
  compressed: boolean;
}

// Session creation response
export interface SessionResponse {
  success: boolean;
  sessionId: string;
  createdAt: number;
  expiresAt: number;
}

// Health check response
export interface HealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: number;
  version: string;
  environment: string;
  checks: {
    kv: boolean;
    anthropic?: boolean;
    openai?: boolean;
  };
}

// Error response structure
export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  timestamp: number;
  requestId: string;
}

// Rate limit info
export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetAt: number;
  retryAfter?: number;
}

// Rate limit state stored in KV
export interface RateLimitState {
  count: number;
  windowStart: number;
  lastRequest: number;
}

// AI Provider request
export interface AIProviderRequest {
  messages: ChatMessage[];
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
}

// AI Provider response
export interface AIProviderResponse {
  content: string;
  model: string;
  tokensUsed?: number;
  finishReason?: string;
}

// Logger entry
export interface LogEntry {
  level: 'debug' | 'info' | 'warn' | 'error';
  timestamp: number;
  requestId: string;
  message: string;
  data?: Record<string, unknown>;
}

// Metrics data
export interface MetricsData {
  requestCount: number;
  errorCount: number;
  totalResponseTimeMs: number;
  avgResponseTimeMs: number;
  rateLimitHits: number;
  aiProviderRequests: {
    anthropic: number;
    openai: number;
  };
  aiProviderErrors: {
    anthropic: number;
    openai: number;
  };
}

// Request context passed through middleware
export interface RequestContext {
  requestId: string;
  startTime: number;
  ip: string;
  userAgent: string;
  path: string;
  method: string;
  sessionId?: string;
  userId?: string;
}

// Route handler signature
export type RouteHandler = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext
) => Promise<Response>;

// Middleware signature
export type Middleware = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  next: () => Promise<Response>
) => Promise<Response>;
