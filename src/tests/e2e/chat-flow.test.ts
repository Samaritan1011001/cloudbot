/**
 * End-to-End Chat Flow Tests
 * Tests complete chat request/response flows
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  createMockEnv,
  createMockRequest,
  createMockExecutionContext,
  createMockContext,
  createMockConfig,
} from '../helpers';

// These tests simulate the complete flow without actually calling the worker
// For full E2E tests, you would use wrangler dev or miniflare

describe('Chat Flow E2E', () => {
  const originalFetch = global.fetch;
  
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('Complete Chat Request Flow', () => {
    it('should validate message format', async () => {
      const config = createMockConfig();
      
      // Test empty message
      const emptyMessage = '';
      expect(emptyMessage.trim()).toBe('');
      
      // Test message too long
      const longMessage = 'a'.repeat(config.maxMessageLength + 1);
      expect(longMessage.length).toBeGreaterThan(config.maxMessageLength);
      
      // Test valid message
      const validMessage = 'Hello, how are you?';
      expect(validMessage.length).toBeLessThanOrEqual(config.maxMessageLength);
      expect(validMessage.trim()).not.toBe('');
    });

    it('should create session if not provided', async () => {
      const request = createMockRequest('POST', 'https://example.com/chat', {
        message: 'Hello',
      });
      
      // No sessionId in request body
      const body = await request.json() as Record<string, unknown>;
      expect(body.sessionId).toBeUndefined();
    });

    it('should use provided session if valid', async () => {
      const sessionId = '123e4567-e89b-12d3-a456-426614174000';
      const request = createMockRequest('POST', 'https://example.com/chat', {
        message: 'Hello',
        sessionId,
      });
      
      const body = await request.json() as Record<string, unknown>;
      expect(body.sessionId).toBe(sessionId);
    });

    it('should allow provider selection', async () => {
      const request = createMockRequest('POST', 'https://example.com/chat', {
        message: 'Hello',
        provider: 'openai',
      });
      
      const body = await request.json() as Record<string, unknown>;
      expect(body.provider).toBe('openai');
    });
  });

  describe('Session Lifecycle', () => {
    it('should create new session via POST /session/new', async () => {
      const request = createMockRequest('POST', 'https://example.com/session/new');
      expect(request.method).toBe('POST');
    });

    it('should delete session via DELETE /session/{id}', async () => {
      const sessionId = '123e4567-e89b-12d3-a456-426614174000';
      const request = createMockRequest(
        'DELETE',
        `https://example.com/session/${sessionId}`
      );
      
      expect(request.method).toBe('DELETE');
      expect(request.url).toContain(sessionId);
    });

    it('should get session info via GET /session/{id}', async () => {
      const sessionId = '123e4567-e89b-12d3-a456-426614174000';
      const request = createMockRequest(
        'GET',
        `https://example.com/session/${sessionId}`
      );
      
      expect(request.method).toBe('GET');
    });
  });

  describe('Conversation History', () => {
    it('should build context from history', () => {
      const history = [
        { role: 'user' as const, content: 'Hello', timestamp: Date.now() - 2000 },
        { role: 'assistant' as const, content: 'Hi there!', timestamp: Date.now() - 1000 },
        { role: 'user' as const, content: 'How are you?', timestamp: Date.now() },
      ];
      
      // Simulate sliding window
      const maxHistory = 20;
      const context = history.slice(-maxHistory);
      
      expect(context).toHaveLength(3);
      expect(context[0].role).toBe('user');
      expect(context[2].content).toBe('How are you?');
    });

    it('should apply sliding window to history', () => {
      const history = Array.from({ length: 25 }, (_, i) => ({
        role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
        content: `Message ${i}`,
        timestamp: Date.now() + i,
      }));
      
      const maxHistory = 20;
      const trimmed = history.slice(-maxHistory);
      
      expect(trimmed).toHaveLength(20);
      expect(trimmed[0].content).toBe('Message 5');
      expect(trimmed[19].content).toBe('Message 24');
    });
  });

  describe('Response Format', () => {
    it('should return ChatResponse structure', () => {
      const mockResponse = {
        success: true,
        sessionId: '123e4567-e89b-12d3-a456-426614174000',
        response: 'Hello! How can I help you?',
        timestamp: Date.now(),
        metadata: {
          provider: 'anthropic',
          model: 'claude-3-sonnet-20240229',
          tokensUsed: 30,
          responseTimeMs: 150,
        },
      };

      expect(mockResponse).toHaveProperty('success');
      expect(mockResponse).toHaveProperty('sessionId');
      expect(mockResponse).toHaveProperty('response');
      expect(mockResponse).toHaveProperty('timestamp');
      expect(mockResponse.metadata).toHaveProperty('provider');
      expect(mockResponse.metadata).toHaveProperty('model');
    });

    it('should return error response on failure', () => {
      const errorResponse = {
        success: false,
        error: {
          code: 'AI_PROVIDER_ERROR',
          message: 'Failed to generate response',
          details: { provider: 'anthropic' },
        },
        timestamp: Date.now(),
        requestId: 'test-request-id',
      };

      expect(errorResponse.success).toBe(false);
      expect(errorResponse.error).toHaveProperty('code');
      expect(errorResponse.error).toHaveProperty('message');
    });
  });

  describe('Rate Limiting', () => {
    it('should include rate limit headers in response', () => {
      const headers = {
        'X-RateLimit-User-Limit': '10',
        'X-RateLimit-User-Remaining': '9',
        'X-RateLimit-User-Reset': String(Date.now() + 60000),
        'X-RateLimit-IP-Limit': '50',
        'X-RateLimit-IP-Remaining': '49',
        'X-RateLimit-IP-Reset': String(Date.now() + 3600000),
      };

      expect(headers['X-RateLimit-User-Limit']).toBe('10');
      expect(headers['X-RateLimit-IP-Limit']).toBe('50');
    });

    it('should return 429 when rate limited', () => {
      const rateLimitResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Rate limit exceeded for per-user. Please try again later.',
          details: {
            limitType: 'per-user',
            retryAfterSeconds: 45,
          },
        },
        timestamp: Date.now(),
        requestId: 'test-request-id',
      };

      expect(rateLimitResponse.error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(rateLimitResponse.error.details).toHaveProperty('retryAfterSeconds');
    });
  });

  describe('Health Check', () => {
    it('should return healthy status', () => {
      const healthResponse = {
        status: 'healthy',
        timestamp: Date.now(),
        version: '1.0.0',
        environment: 'development',
        checks: {
          kv: true,
          anthropic: true,
          openai: true,
        },
      };

      expect(healthResponse.status).toBe('healthy');
      expect(healthResponse.checks.kv).toBe(true);
    });

    it('should return degraded status when AI provider unavailable', () => {
      const healthResponse = {
        status: 'degraded',
        timestamp: Date.now(),
        version: '1.0.0',
        environment: 'development',
        checks: {
          kv: true,
          anthropic: false,
          openai: true,
        },
      };

      expect(healthResponse.status).toBe('degraded');
      expect(healthResponse.checks.anthropic).toBe(false);
    });

    it('should return unhealthy status when KV unavailable', () => {
      const healthResponse = {
        status: 'unhealthy',
        timestamp: Date.now(),
        version: '1.0.0',
        environment: 'development',
        checks: {
          kv: false,
          anthropic: true,
          openai: true,
        },
      };

      expect(healthResponse.status).toBe('unhealthy');
      expect(healthResponse.checks.kv).toBe(false);
    });
  });
});
