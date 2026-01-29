/**
 * Request Validation Middleware
 * Validates incoming request format and content
 */

import { ChatRequest, Env, RequestContext, Middleware } from '../types';
import { sanitizeMessage, sanitizeSessionId, sanitizeProvider, validateMessage } from '../utils/sanitize';
import { loadConfig } from '../config';
import { createErrorResponse } from './error-handler';

/**
 * Validate chat request body
 */
export interface ValidatedChatRequest {
  message: string;
  sessionId?: string;
  provider?: 'anthropic' | 'openai';
}

export async function validateChatRequest(
  request: Request,
  maxMessageLength: number
): Promise<{ valid: true; data: ValidatedChatRequest } | { valid: false; error: Response }> {
  // Check content type
  const contentType = request.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    return {
      valid: false,
      error: createErrorResponse(
        'INVALID_CONTENT_TYPE',
        'Content-Type must be application/json',
        400,
        'validation-error'
      ),
    };
  }

  // Parse body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      valid: false,
      error: createErrorResponse(
        'INVALID_JSON',
        'Request body must be valid JSON',
        400,
        'validation-error'
      ),
    };
  }

  // Validate body structure
  if (typeof body !== 'object' || body === null) {
    return {
      valid: false,
      error: createErrorResponse(
        'INVALID_REQUEST_BODY',
        'Request body must be an object',
        400,
        'validation-error'
      ),
    };
  }

  const chatRequest = body as Record<string, unknown>;

  // Validate message field
  const messageValidation = validateMessage(chatRequest.message, maxMessageLength);
  if (!messageValidation.valid) {
    return {
      valid: false,
      error: createErrorResponse(
        'INVALID_MESSAGE',
        messageValidation.errors.join(', '),
        400,
        'validation-error'
      ),
    };
  }

  // Build validated request
  const validated: ValidatedChatRequest = {
    message: messageValidation.sanitized!,
  };

  // Validate optional session ID
  if (chatRequest.sessionId !== undefined) {
    if (typeof chatRequest.sessionId !== 'string') {
      return {
        valid: false,
        error: createErrorResponse(
          'INVALID_SESSION_ID',
          'sessionId must be a string',
          400,
          'validation-error'
        ),
      };
    }
    
    const sanitizedSessionId = sanitizeSessionId(chatRequest.sessionId);
    if (!sanitizedSessionId) {
      return {
        valid: false,
        error: createErrorResponse(
          'INVALID_SESSION_ID',
          'sessionId must be a valid UUID',
          400,
          'validation-error'
        ),
      };
    }
    validated.sessionId = sanitizedSessionId;
  }

  // Validate optional provider
  if (chatRequest.provider !== undefined) {
    if (typeof chatRequest.provider !== 'string') {
      return {
        valid: false,
        error: createErrorResponse(
          'INVALID_PROVIDER',
          'provider must be a string',
          400,
          'validation-error'
        ),
      };
    }
    
    const sanitizedProvider = sanitizeProvider(chatRequest.provider);
    if (!sanitizedProvider) {
      return {
        valid: false,
        error: createErrorResponse(
          'INVALID_PROVIDER',
          'provider must be either "anthropic" or "openai"',
          400,
          'validation-error'
        ),
      };
    }
    validated.provider = sanitizedProvider;
  }

  return { valid: true, data: validated };
}

/**
 * Validation middleware
 */
export function createValidationMiddleware(): Middleware {
  return async (request, env, ctx, context, next) => {
    // Only validate POST requests to /chat
    if (request.method === 'POST' && context.path === '/chat') {
      const config = loadConfig(env);
      const validation = await validateChatRequest(request, config.maxMessageLength);
      
      if (!validation.valid) {
        return validation.error;
      }
      
      // Store validated data in request for handlers
      // Note: We attach to context as a workaround since we can't modify Request
      (context as Record<string, unknown>).validatedBody = validation.data;
    }
    
    return next();
  };
}

/**
 * Validate session ID parameter from URL
 */
export function validateSessionIdParam(
  sessionId: string | null
): { valid: true; sessionId: string } | { valid: false; error: Response } {
  if (!sessionId) {
    return {
      valid: false,
      error: createErrorResponse(
        'MISSING_SESSION_ID',
        'Session ID is required',
        400,
        'validation-error'
      ),
    };
  }

  const sanitized = sanitizeSessionId(sessionId);
  if (!sanitized) {
    return {
      valid: false,
      error: createErrorResponse(
        'INVALID_SESSION_ID',
        'Session ID must be a valid UUID',
        400,
        'validation-error'
      ),
    };
  }

  return { valid: true, sessionId: sanitized };
}
