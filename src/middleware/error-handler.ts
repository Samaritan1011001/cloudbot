/**
 * Error Handler Middleware
 * Provides structured error responses and global error handling
 */

import { ErrorResponse, RequestContext, Middleware } from '../types';
import { Logger } from '../utils/logger';

/**
 * Error codes mapping
 */
export const ERROR_CODES = {
  // Client errors (4xx)
  INVALID_REQUEST: { code: 'INVALID_REQUEST', status: 400 },
  INVALID_JSON: { code: 'INVALID_JSON', status: 400 },
  INVALID_CONTENT_TYPE: { code: 'INVALID_CONTENT_TYPE', status: 400 },
  INVALID_MESSAGE: { code: 'INVALID_MESSAGE', status: 400 },
  INVALID_SESSION_ID: { code: 'INVALID_SESSION_ID', status: 400 },
  INVALID_PROVIDER: { code: 'INVALID_PROVIDER', status: 400 },
  MISSING_SESSION_ID: { code: 'MISSING_SESSION_ID', status: 400 },
  SESSION_NOT_FOUND: { code: 'SESSION_NOT_FOUND', status: 404 },
  ENDPOINT_NOT_FOUND: { code: 'ENDPOINT_NOT_FOUND', status: 404 },
  METHOD_NOT_ALLOWED: { code: 'METHOD_NOT_ALLOWED', status: 405 },
  RATE_LIMIT_EXCEEDED: { code: 'RATE_LIMIT_EXCEEDED', status: 429 },
  
  // Server errors (5xx)
  INTERNAL_ERROR: { code: 'INTERNAL_ERROR', status: 500 },
  AI_PROVIDER_ERROR: { code: 'AI_PROVIDER_ERROR', status: 502 },
  SERVICE_UNAVAILABLE: { code: 'SERVICE_UNAVAILABLE', status: 503 },
  CONFIGURATION_ERROR: { code: 'CONFIGURATION_ERROR', status: 500 },
} as const;

/**
 * Application error class
 */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 500,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * Create a structured error response
 */
export function createErrorResponse(
  code: string,
  message: string,
  statusCode: number = 500,
  requestId: string = 'unknown',
  details?: Record<string, unknown>
): Response {
  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      code,
      message,
      details,
    },
    timestamp: Date.now(),
    requestId,
  };

  return new Response(JSON.stringify(errorResponse), {
    status: statusCode,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': requestId,
    },
  });
}

/**
 * Create rate limit exceeded response with Retry-After header
 */
export function createRateLimitResponse(
  requestId: string,
  retryAfterSeconds: number,
  limitType: 'per-user' | 'per-ip'
): Response {
  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: `Rate limit exceeded for ${limitType}. Please try again later.`,
      details: {
        limitType,
        retryAfterSeconds,
      },
    },
    timestamp: Date.now(),
    requestId,
  };

  return new Response(JSON.stringify(errorResponse), {
    status: 429,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': requestId,
      'Retry-After': String(retryAfterSeconds),
    },
  });
}

/**
 * Error handler middleware
 */
export function createErrorHandlerMiddleware(logger: Logger): Middleware {
  return async (request, env, ctx, context, next) => {
    try {
      return await next();
    } catch (error) {
      // Log the error
      logger.error('Unhandled error', error, {}, context);

      // Handle known error types
      if (error instanceof AppError) {
        return createErrorResponse(
          error.code,
          error.message,
          error.statusCode,
          context.requestId,
          error.details
        );
      }

      // Handle generic errors
      const message = error instanceof Error ? error.message : 'An unexpected error occurred';
      
      // Don't expose internal error details in production
      const safeMessage = env.ENVIRONMENT === 'production'
        ? 'An unexpected error occurred'
        : message;

      return createErrorResponse(
        'INTERNAL_ERROR',
        safeMessage,
        500,
        context.requestId
      );
    }
  };
}

/**
 * Create 404 Not Found response
 */
export function createNotFoundResponse(requestId: string, path: string): Response {
  return createErrorResponse(
    'ENDPOINT_NOT_FOUND',
    `Endpoint not found: ${path}`,
    404,
    requestId
  );
}

/**
 * Create 405 Method Not Allowed response
 */
export function createMethodNotAllowedResponse(
  requestId: string,
  method: string,
  allowedMethods: string[]
): Response {
  const response = createErrorResponse(
    'METHOD_NOT_ALLOWED',
    `Method ${method} not allowed`,
    405,
    requestId,
    { allowedMethods }
  );

  // Clone response to add Allow header
  const headers = new Headers(response.headers);
  headers.set('Allow', allowedMethods.join(', '));

  return new Response(response.body, {
    status: 405,
    headers,
  });
}
