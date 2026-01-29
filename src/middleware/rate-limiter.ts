/**
 * Rate Limiter Middleware
 * Implements per-user and per-IP rate limiting using Cloudflare KV
 */

import { Env, RateLimitInfo, RateLimitState, RequestContext, WorkerConfig } from '../types';
import { Logger } from '../utils/logger';
import { createRateLimitResponse } from './error-handler';

const RATE_LIMIT_PREFIX = 'ratelimit:';
const USER_RATE_LIMIT_PREFIX = `${RATE_LIMIT_PREFIX}user:`;
const IP_RATE_LIMIT_PREFIX = `${RATE_LIMIT_PREFIX}ip:`;

/**
 * Rate limiter class
 */
export class RateLimiter {
  private readonly kv: KVNamespace;
  private readonly config: WorkerConfig;
  private readonly logger: Logger;

  constructor(kv: KVNamespace, config: WorkerConfig, logger: Logger) {
    this.kv = kv;
    this.config = config;
    this.logger = logger;
  }

  /**
   * Check per-user rate limit (messages per minute)
   */
  async checkUserLimit(userId: string, context: RequestContext): Promise<RateLimitInfo> {
    const key = `${USER_RATE_LIMIT_PREFIX}${userId}`;
    const windowMs = 60 * 1000; // 1 minute
    const limit = this.config.rateLimitMessagesPerMinute;
    
    return this.checkLimit(key, limit, windowMs, context);
  }

  /**
   * Check per-IP rate limit (requests per hour)
   */
  async checkIPLimit(ipHash: string, context: RequestContext): Promise<RateLimitInfo> {
    const key = `${IP_RATE_LIMIT_PREFIX}${ipHash}`;
    const windowMs = 60 * 60 * 1000; // 1 hour
    const limit = this.config.rateLimitRequestsPerHour;
    
    return this.checkLimit(key, limit, windowMs, context);
  }

  /**
   * Generic rate limit check
   */
  private async checkLimit(
    key: string,
    limit: number,
    windowMs: number,
    context: RequestContext
  ): Promise<RateLimitInfo> {
    const now = Date.now();
    
    // Get current state
    let state: RateLimitState;
    try {
      const rawState = await this.kv.get(key);
      if (rawState) {
        state = JSON.parse(rawState);
        
        // Check if window has expired
        if (now - state.windowStart >= windowMs) {
          // Reset window
          state = {
            count: 0,
            windowStart: now,
            lastRequest: now,
          };
        }
      } else {
        // Initialize new state
        state = {
          count: 0,
          windowStart: now,
          lastRequest: now,
        };
      }
    } catch (error) {
      this.logger.warn('Error reading rate limit state', { key, error }, context);
      // Default to allowing request on error
      return {
        remaining: limit,
        limit,
        resetAt: now + windowMs,
      };
    }

    // Increment count
    state.count++;
    state.lastRequest = now;

    // Calculate reset time
    const resetAt = state.windowStart + windowMs;

    // Save updated state with TTL
    try {
      const ttlSeconds = Math.ceil(windowMs / 1000);
      await this.kv.put(key, JSON.stringify(state), {
        expirationTtl: ttlSeconds,
      });
    } catch (error) {
      this.logger.warn('Error saving rate limit state', { key, error }, context);
    }

    const remaining = Math.max(0, limit - state.count);
    const info: RateLimitInfo = {
      remaining,
      limit,
      resetAt,
    };

    // Calculate retry-after if limit exceeded
    if (remaining <= 0) {
      info.retryAfter = Math.ceil((resetAt - now) / 1000);
    }

    return info;
  }

  /**
   * Get rate limit headers for response
   */
  getRateLimitHeaders(info: RateLimitInfo, type: 'user' | 'ip'): Record<string, string> {
    const prefix = `X-RateLimit-${type === 'user' ? 'User' : 'IP'}`;
    const headers: Record<string, string> = {
      [`${prefix}-Limit`]: String(info.limit),
      [`${prefix}-Remaining`]: String(info.remaining),
      [`${prefix}-Reset`]: String(info.resetAt),
    };

    if (info.retryAfter !== undefined) {
      headers['Retry-After'] = String(info.retryAfter);
    }

    return headers;
  }
}

/**
 * Hash IP address for storage key
 */
export function hashIP(ip: string): string {
  let hash = 0;
  for (let i = 0; i < ip.length; i++) {
    const char = ip.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

/**
 * Get user identifier from request (session ID or hashed IP)
 */
export function getUserIdentifier(context: RequestContext): string {
  return context.sessionId || `anon_${hashIP(context.ip)}`;
}

/**
 * Create rate limiter middleware
 */
export function createRateLimiterMiddleware(
  config: WorkerConfig,
  logger: Logger
) {
  return async (
    request: Request,
    env: Env,
    ctx: ExecutionContext,
    context: RequestContext,
    next: () => Promise<Response>
  ): Promise<Response> => {
    // Skip rate limiting for health checks
    if (context.path === '/health') {
      return next();
    }

    const rateLimiter = new RateLimiter(env.SESSIONS, config, logger);
    const ipHash = hashIP(context.ip);
    const userId = getUserIdentifier(context);

    // Check IP rate limit
    const ipLimit = await rateLimiter.checkIPLimit(ipHash, context);
    if (ipLimit.remaining <= 0) {
      logger.warn('IP rate limit exceeded', { ipHash, limit: ipLimit }, context);
      return createRateLimitResponse(
        context.requestId,
        ipLimit.retryAfter!,
        'per-ip'
      );
    }

    // Check user rate limit for chat endpoints
    if (context.path === '/chat' && request.method === 'POST') {
      const userLimit = await rateLimiter.checkUserLimit(userId, context);
      if (userLimit.remaining <= 0) {
        logger.warn('User rate limit exceeded', { userId, limit: userLimit }, context);
        return createRateLimitResponse(
          context.requestId,
          userLimit.retryAfter!,
          'per-user'
        );
      }
    }

    // Proceed with request
    const response = await next();

    // Add rate limit headers to response
    const headers = new Headers(response.headers);
    const ipHeaders = rateLimiter.getRateLimitHeaders(ipLimit, 'ip');
    Object.entries(ipHeaders).forEach(([key, value]) => headers.set(key, value));

    return new Response(response.body, {
      status: response.status,
      headers,
    });
  };
}

/**
 * Create rate limiter instance
 */
export function createRateLimiter(
  env: Env,
  config: WorkerConfig,
  logger: Logger
): RateLimiter {
  return new RateLimiter(env.SESSIONS, config, logger);
}
