/**
 * Session Handlers
 * Handle session creation and deletion endpoints
 */

import { Env, SessionResponse, RequestContext, WorkerConfig } from '../types';
import { SessionManager, createSessionManager } from '../session/session-manager';
import { Logger } from '../utils/logger';
import { createErrorResponse, AppError } from '../middleware/error-handler';
import { validateSessionIdParam } from '../middleware/validation';
import { hashIP } from '../middleware/rate-limiter';

/**
 * Handle POST /session/new - Create a new session
 */
export async function handleCreateSession(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  config: WorkerConfig,
  logger: Logger
): Promise<Response> {
  const sessionManager = createSessionManager(env, config, logger);

  try {
    // Create session with metadata
    const session = await sessionManager.createSession({
      userAgent: context.userAgent,
      ipHash: hashIP(context.ip),
    });

    const response: SessionResponse = {
      success: true,
      sessionId: session.id,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
    };

    logger.info('Session created', { sessionId: session.id }, context);

    return new Response(JSON.stringify(response), {
      status: 201,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': context.requestId,
      },
    });
  } catch (error) {
    logger.error('Failed to create session', error, {}, context);
    throw new AppError(
      'INTERNAL_ERROR',
      'Failed to create session',
      500
    );
  }
}

/**
 * Handle DELETE /session/{id} - Delete a session
 */
export async function handleDeleteSession(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  config: WorkerConfig,
  logger: Logger,
  sessionId: string
): Promise<Response> {
  // Validate session ID
  const validation = validateSessionIdParam(sessionId);
  if (!validation.valid) {
    return validation.error;
  }

  const sessionManager = createSessionManager(env, config, logger);

  try {
    // Check if session exists
    const exists = await sessionManager.isValidSession(validation.sessionId);
    if (!exists) {
      return createErrorResponse(
        'SESSION_NOT_FOUND',
        'Session not found',
        404,
        context.requestId
      );
    }

    // Delete session
    const success = await sessionManager.deleteSession(validation.sessionId);
    
    if (!success) {
      throw new AppError(
        'INTERNAL_ERROR',
        'Failed to delete session',
        500
      );
    }

    logger.info('Session deleted', { sessionId: validation.sessionId }, context);

    return new Response(JSON.stringify({
      success: true,
      message: 'Session deleted successfully',
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': context.requestId,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.error('Failed to delete session', error, { sessionId }, context);
    throw new AppError(
      'INTERNAL_ERROR',
      'Failed to delete session',
      500
    );
  }
}

/**
 * Handle GET /session/{id} - Get session info (optional endpoint)
 */
export async function handleGetSession(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  config: WorkerConfig,
  logger: Logger,
  sessionId: string
): Promise<Response> {
  // Validate session ID
  const validation = validateSessionIdParam(sessionId);
  if (!validation.valid) {
    return validation.error;
  }

  const sessionManager = createSessionManager(env, config, logger);

  try {
    const session = await sessionManager.getSession(validation.sessionId);
    
    if (!session) {
      return createErrorResponse(
        'SESSION_NOT_FOUND',
        'Session not found or expired',
        404,
        context.requestId
      );
    }

    // Return session info (without full conversation history for privacy)
    return new Response(JSON.stringify({
      success: true,
      session: {
        id: session.id,
        createdAt: session.createdAt,
        lastAccessedAt: session.lastAccessedAt,
        expiresAt: session.expiresAt,
        messageCount: session.conversationHistory.length,
      },
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': context.requestId,
      },
    });
  } catch (error) {
    logger.error('Failed to get session', error, { sessionId }, context);
    throw new AppError(
      'INTERNAL_ERROR',
      'Failed to retrieve session',
      500
    );
  }
}
