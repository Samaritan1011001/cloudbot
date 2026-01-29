/**
 * ClawdBot - AI Chat Application on Cloudflare Workers
 * Main entry point and HTTP request router
 */

import { Env, RequestContext } from './types';
import { loadConfig, validateConfig, APP_VERSION } from './config';
import { createLogger, Logger } from './utils/logger';
import { getMetricsCollector } from './utils/metrics';
import { 
  createErrorHandlerMiddleware, 
  createNotFoundResponse,
  createMethodNotAllowedResponse 
} from './middleware/error-handler';
import { createRateLimiterMiddleware } from './middleware/rate-limiter';
import { handleHealthCheck } from './handlers/health';
import { handleCreateSession, handleDeleteSession, handleGetSession } from './handlers/session';
import { handleChat } from './handlers/chat';

/**
 * Generate a unique request ID
 */
function generateRequestId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Extract client IP from request
 */
function getClientIP(request: Request): string {
  return request.headers.get('cf-connecting-ip') || 
         request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
         '0.0.0.0';
}

/**
 * Create request context
 */
function createRequestContext(request: Request): RequestContext {
  const url = new URL(request.url);
  return {
    requestId: generateRequestId(),
    startTime: Date.now(),
    ip: getClientIP(request),
    userAgent: request.headers.get('user-agent') || 'unknown',
    path: url.pathname,
    method: request.method,
  };
}

/**
 * Parse session ID from URL path
 * e.g., /session/123e4567-e89b-12d3-a456-426614174000
 */
function parseSessionIdFromPath(path: string): string | null {
  const sessionMatch = path.match(/^\/session\/([a-f0-9-]+)$/i);
  return sessionMatch ? sessionMatch[1] : null;
}

/**
 * Router - maps requests to handlers
 */
async function router(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  logger: Logger
): Promise<Response> {
  const config = loadConfig(env);
  const { path, method } = context;

  // Health check endpoint
  if (path === '/health') {
    if (method !== 'GET') {
      return createMethodNotAllowedResponse(context.requestId, method, ['GET']);
    }
    return handleHealthCheck(request, env, ctx, context, config, logger);
  }

  // Chat endpoint
  if (path === '/chat') {
    if (method !== 'POST') {
      return createMethodNotAllowedResponse(context.requestId, method, ['POST']);
    }
    return handleChat(request, env, ctx, context, config, logger);
  }

  // Session creation endpoint
  if (path === '/session/new') {
    if (method !== 'POST') {
      return createMethodNotAllowedResponse(context.requestId, method, ['POST']);
    }
    return handleCreateSession(request, env, ctx, context, config, logger);
  }

  // Session management endpoints (with ID parameter)
  const sessionId = parseSessionIdFromPath(path);
  if (sessionId) {
    if (method === 'DELETE') {
      return handleDeleteSession(request, env, ctx, context, config, logger, sessionId);
    }
    if (method === 'GET') {
      return handleGetSession(request, env, ctx, context, config, logger, sessionId);
    }
    return createMethodNotAllowedResponse(context.requestId, method, ['GET', 'DELETE']);
  }

  // Root endpoint - API info
  if (path === '/') {
    if (method !== 'GET') {
      return createMethodNotAllowedResponse(context.requestId, method, ['GET']);
    }
    return new Response(JSON.stringify({
      name: 'ClawdBot API',
      version: APP_VERSION,
      endpoints: {
        'POST /chat': 'Send a chat message',
        'GET /health': 'Health check',
        'POST /session/new': 'Create a new session',
        'GET /session/{id}': 'Get session info',
        'DELETE /session/{id}': 'Delete a session',
      },
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': context.requestId,
      },
    });
  }

  // 404 for unknown endpoints
  return createNotFoundResponse(context.requestId, path);
}

/**
 * Main worker entry point
 */
export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    // Create request context
    const context = createRequestContext(request);
    
    // Load configuration
    const config = loadConfig(env);
    
    // Create logger
    const logger = createLogger(config);
    
    // Log incoming request
    logger.debug('Incoming request', {
      method: context.method,
      path: context.path,
    }, context);

    // Validate configuration on first request (logs warnings)
    const configValidation = validateConfig(env);
    if (!configValidation.valid) {
      logger.warn('Configuration validation failed', {
        errors: configValidation.errors,
      }, context);
    }

    // Create middleware chain
    const errorHandler = createErrorHandlerMiddleware(logger);
    const rateLimiter = createRateLimiterMiddleware(config, logger);

    // Execute middleware chain
    const response = await errorHandler(
      request,
      env,
      ctx,
      context,
      async () => {
        return rateLimiter(
          request,
          env,
          ctx,
          context,
          async () => {
            return router(request, env, ctx, context, logger);
          }
        );
      }
    );

    // Log response
    const responseTime = Date.now() - context.startTime;
    logger.info('Request completed', {
      status: response.status,
      responseTimeMs: responseTime,
    }, context);

    // Get metrics and potentially flush
    const metrics = getMetricsCollector(logger);
    if (metrics.shouldFlush()) {
      ctx.waitUntil(Promise.resolve().then(() => metrics.flush(context)));
    }

    return response;
  },
};
