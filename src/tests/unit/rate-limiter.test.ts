/**
 * Rate Limiter Unit Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RateLimiter, hashIP, getUserIdentifier } from '../../middleware/rate-limiter';
import { Logger } from '../../utils/logger';
import { createMockConfig, createMockContext } from '../helpers';

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter;
  let mockKV: Map<string, string>;
  let mockKVNamespace: KVNamespace;
  let mockLogger: Logger;
  const config = createMockConfig({
    rateLimitMessagesPerMinute: 10,
    rateLimitRequestsPerHour: 50,
  });

  beforeEach(() => {
    mockKV = new Map();
    
    mockKVNamespace = {
      get: vi.fn(async (key: string) => mockKV.get(key) || null),
      put: vi.fn(async (key: string, value: string) => {
        mockKV.set(key, value);
      }),
      delete: vi.fn(async (key: string) => {
        mockKV.delete(key);
      }),
    } as unknown as KVNamespace;

    mockLogger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as unknown as Logger;

    rateLimiter = new RateLimiter(mockKVNamespace, config, mockLogger);
  });

  describe('checkUserLimit', () => {
    it('should allow first request within limit', async () => {
      const context = createMockContext();
      const result = await rateLimiter.checkUserLimit('user-1', context);
      
      expect(result.remaining).toBe(config.rateLimitMessagesPerMinute - 1);
      expect(result.limit).toBe(config.rateLimitMessagesPerMinute);
      expect(result.retryAfter).toBeUndefined();
    });

    it('should decrement remaining count on subsequent requests', async () => {
      const context = createMockContext();
      
      // First request
      await rateLimiter.checkUserLimit('user-1', context);
      
      // Second request
      const result = await rateLimiter.checkUserLimit('user-1', context);
      
      expect(result.remaining).toBe(config.rateLimitMessagesPerMinute - 2);
    });

    it('should return 0 remaining when limit exceeded', async () => {
      const context = createMockContext();
      
      // Exhaust the limit
      for (let i = 0; i < config.rateLimitMessagesPerMinute; i++) {
        await rateLimiter.checkUserLimit('user-1', context);
      }
      
      // One more request
      const result = await rateLimiter.checkUserLimit('user-1', context);
      
      expect(result.remaining).toBe(0);
      expect(result.retryAfter).toBeDefined();
      expect(result.retryAfter).toBeGreaterThan(0);
    });

    it('should reset after window expires', async () => {
      const context = createMockContext();
      
      // Set up state with old window
      const oldState = JSON.stringify({
        count: config.rateLimitMessagesPerMinute,
        windowStart: Date.now() - 70000, // 70 seconds ago (window is 60s)
        lastRequest: Date.now() - 70000,
      });
      mockKV.set('ratelimit:user:user-1', oldState);

      const result = await rateLimiter.checkUserLimit('user-1', context);
      
      // Should have reset
      expect(result.remaining).toBe(config.rateLimitMessagesPerMinute - 1);
    });

    it('should handle KV read errors gracefully', async () => {
      const context = createMockContext();
      (mockKVNamespace.get as vi.Mock).mockRejectedValueOnce(new Error('KV error'));
      
      const result = await rateLimiter.checkUserLimit('user-1', context);
      
      // Should allow request on error
      expect(result.remaining).toBe(config.rateLimitMessagesPerMinute);
      expect(mockLogger.warn).toHaveBeenCalled();
    });
  });

  describe('checkIPLimit', () => {
    it('should allow first request within limit', async () => {
      const context = createMockContext();
      const result = await rateLimiter.checkIPLimit('ip-hash-1', context);
      
      expect(result.remaining).toBe(config.rateLimitRequestsPerHour - 1);
      expect(result.limit).toBe(config.rateLimitRequestsPerHour);
    });

    it('should use separate limits from user limits', async () => {
      const context = createMockContext();
      
      // Max out user limit
      for (let i = 0; i < config.rateLimitMessagesPerMinute; i++) {
        await rateLimiter.checkUserLimit('user-1', context);
      }
      
      // IP limit should still have room
      const result = await rateLimiter.checkIPLimit('ip-hash-1', context);
      
      expect(result.remaining).toBe(config.rateLimitRequestsPerHour - 1);
    });
  });

  describe('getRateLimitHeaders', () => {
    it('should return correct headers for user limit', () => {
      const info = {
        remaining: 5,
        limit: 10,
        resetAt: Date.now() + 60000,
      };
      
      const headers = rateLimiter.getRateLimitHeaders(info, 'user');
      
      expect(headers['X-RateLimit-User-Limit']).toBe('10');
      expect(headers['X-RateLimit-User-Remaining']).toBe('5');
      expect(headers['X-RateLimit-User-Reset']).toBeDefined();
    });

    it('should return correct headers for IP limit', () => {
      const info = {
        remaining: 45,
        limit: 50,
        resetAt: Date.now() + 3600000,
      };
      
      const headers = rateLimiter.getRateLimitHeaders(info, 'ip');
      
      expect(headers['X-RateLimit-IP-Limit']).toBe('50');
      expect(headers['X-RateLimit-IP-Remaining']).toBe('45');
    });

    it('should include Retry-After when set', () => {
      const info = {
        remaining: 0,
        limit: 10,
        resetAt: Date.now() + 60000,
        retryAfter: 60,
      };
      
      const headers = rateLimiter.getRateLimitHeaders(info, 'user');
      
      expect(headers['Retry-After']).toBe('60');
    });
  });
});

describe('hashIP', () => {
  it('should produce consistent hash for same IP', () => {
    const hash1 = hashIP('192.168.1.1');
    const hash2 = hashIP('192.168.1.1');
    
    expect(hash1).toBe(hash2);
  });

  it('should produce different hashes for different IPs', () => {
    const hash1 = hashIP('192.168.1.1');
    const hash2 = hashIP('192.168.1.2');
    
    expect(hash1).not.toBe(hash2);
  });

  it('should return a hex string', () => {
    const hash = hashIP('10.0.0.1');
    
    expect(hash).toMatch(/^[0-9a-f]+$/);
  });
});

describe('getUserIdentifier', () => {
  it('should return session ID if available', () => {
    const context = createMockContext({ sessionId: 'session-123' });
    
    const identifier = getUserIdentifier(context);
    
    expect(identifier).toBe('session-123');
  });

  it('should return hashed IP with prefix if no session', () => {
    const context = createMockContext({
      sessionId: undefined,
      ip: '192.168.1.1',
    });
    
    const identifier = getUserIdentifier(context);
    
    expect(identifier).toMatch(/^anon_[0-9a-f]+$/);
  });
});
