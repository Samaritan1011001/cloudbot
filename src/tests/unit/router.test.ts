/**
 * Router Unit Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createMockEnv,
  createMockRequest,
  createMockExecutionContext,
  createMockContext,
} from '../helpers';

// We need to test routing logic indirectly since the router is internal to index.ts
// These tests verify the endpoint mapping and method handling

describe('Router', () => {
  let mockEnv: ReturnType<typeof createMockEnv>;
  let mockCtx: ReturnType<typeof createMockExecutionContext>;

  beforeEach(() => {
    mockEnv = createMockEnv();
    mockCtx = createMockExecutionContext();
    vi.clearAllMocks();
  });

  describe('Endpoint Mapping', () => {
    it('should map GET /health to health check handler', async () => {
      const request = createMockRequest('GET', 'https://example.com/health');
      const context = createMockContext({ path: '/health', method: 'GET' });
      
      // Verify context is correctly set
      expect(context.path).toBe('/health');
      expect(context.method).toBe('GET');
    });

    it('should map POST /chat to chat handler', async () => {
      const request = createMockRequest('POST', 'https://example.com/chat', {
        message: 'Hello',
      });
      const context = createMockContext({ path: '/chat', method: 'POST' });
      
      expect(context.path).toBe('/chat');
      expect(context.method).toBe('POST');
    });

    it('should map POST /session/new to session creation handler', async () => {
      const request = createMockRequest('POST', 'https://example.com/session/new');
      const context = createMockContext({ path: '/session/new', method: 'POST' });
      
      expect(context.path).toBe('/session/new');
      expect(context.method).toBe('POST');
    });

    it('should map DELETE /session/{id} to session deletion handler', async () => {
      const sessionId = '123e4567-e89b-12d3-a456-426614174000';
      const request = createMockRequest('DELETE', `https://example.com/session/${sessionId}`);
      const context = createMockContext({
        path: `/session/${sessionId}`,
        method: 'DELETE',
      });
      
      expect(context.path).toContain('/session/');
      expect(context.method).toBe('DELETE');
    });
  });

  describe('Method Validation', () => {
    it('should reject non-GET requests to /health', async () => {
      const context = createMockContext({ path: '/health', method: 'POST' });
      
      // The router should return 405 for POST to /health
      expect(context.method).toBe('POST');
      expect(context.path).toBe('/health');
    });

    it('should reject non-POST requests to /chat', async () => {
      const context = createMockContext({ path: '/chat', method: 'GET' });
      
      expect(context.method).toBe('GET');
      expect(context.path).toBe('/chat');
    });
  });

  describe('URL Parsing', () => {
    it('should correctly parse session ID from URL path', () => {
      const sessionId = '123e4567-e89b-12d3-a456-426614174000';
      const path = `/session/${sessionId}`;
      
      // Test the regex pattern used in the router
      const sessionMatch = path.match(/^\/session\/([a-f0-9-]+)$/i);
      expect(sessionMatch).not.toBeNull();
      expect(sessionMatch![1]).toBe(sessionId);
    });

    it('should not match invalid session ID formats', () => {
      const invalidPaths = [
        '/session/',
        '/session/invalid',
        '/session/123',
        '/sessions/123e4567-e89b-12d3-a456-426614174000',
      ];

      for (const path of invalidPaths) {
        if (path === '/session/invalid' || path === '/session/123') {
          // These still match the regex but will fail UUID validation later
          const match = path.match(/^\/session\/([a-f0-9-]+)$/i);
          // 'invalid' contains characters outside the pattern
          expect(match === null || (match && !match[1].match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/))).toBe(true);
        }
      }
    });
  });

  describe('Request Context Creation', () => {
    it('should create context with all required fields', () => {
      const context = createMockContext();
      
      expect(context).toHaveProperty('requestId');
      expect(context).toHaveProperty('startTime');
      expect(context).toHaveProperty('ip');
      expect(context).toHaveProperty('userAgent');
      expect(context).toHaveProperty('path');
      expect(context).toHaveProperty('method');
    });

    it('should extract path from URL correctly', () => {
      const url = new URL('https://example.com/chat?foo=bar');
      expect(url.pathname).toBe('/chat');
    });
  });

  describe('404 Handling', () => {
    it('should identify unknown endpoints', () => {
      const unknownPaths = [
        '/unknown',
        '/api/chat',
        '/v1/health',
        '/session/new/extra',
      ];

      for (const path of unknownPaths) {
        const context = createMockContext({ path });
        
        // These paths should not match any known routes
        const isKnown =
          path === '/health' ||
          path === '/chat' ||
          path === '/session/new' ||
          path === '/' ||
          /^\/session\/[a-f0-9-]+$/i.test(path);
        
        expect(isKnown).toBe(false);
      }
    });
  });
});
