/**
 * Session Manager Unit Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SessionManager } from '../../session/session-manager';
import { KVStorage } from '../../session/kv-storage';
import { Logger } from '../../utils/logger';
import {
  createMockEnv,
  createMockConfig,
  createMockSession,
  createMockContext,
} from '../helpers';

describe('SessionManager', () => {
  let sessionManager: SessionManager;
  let mockKV: Map<string, string>;
  let mockLogger: Logger;
  let mockStorage: KVStorage;
  const config = createMockConfig();

  beforeEach(() => {
    mockKV = new Map();
    
    // Create mock logger
    mockLogger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as unknown as Logger;

    // Create mock KV storage
    mockStorage = {
      get: vi.fn(async (key: string) => {
        const data = mockKV.get(key);
        return data ? JSON.parse(data) : null;
      }),
      put: vi.fn(async (key: string, data: object) => {
        mockKV.set(key, JSON.stringify(data));
        return true;
      }),
      delete: vi.fn(async (key: string) => {
        mockKV.delete(key);
        return true;
      }),
      exists: vi.fn(async (key: string) => mockKV.has(key)),
      list: vi.fn(async () => Array.from(mockKV.keys())),
    } as unknown as KVStorage;

    sessionManager = new SessionManager(mockStorage, config, mockLogger);
  });

  describe('createSession', () => {
    it('should create a new session with valid UUID', async () => {
      const session = await sessionManager.createSession();
      
      expect(session).toBeDefined();
      expect(session.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
      expect(session.conversationHistory).toEqual([]);
      expect(session.createdAt).toBeLessThanOrEqual(Date.now());
      expect(session.expiresAt).toBeGreaterThan(Date.now());
    });

    it('should create session with metadata', async () => {
      const metadata = {
        userAgent: 'test-agent',
        ipHash: 'abc123',
      };
      
      const session = await sessionManager.createSession(metadata);
      
      expect(session.metadata).toEqual(metadata);
    });

    it('should store session in KV', async () => {
      const session = await sessionManager.createSession();
      
      expect(mockStorage.put).toHaveBeenCalledWith(
        session.id,
        expect.objectContaining({ id: session.id }),
        config.sessionTTLSeconds
      );
    });
  });

  describe('getSession', () => {
    it('should return null for non-existent session', async () => {
      const session = await sessionManager.getSession('non-existent-id');
      
      expect(session).toBeNull();
    });

    it('should return session if exists and not expired', async () => {
      const existingSession = createMockSession({
        id: 'existing-session',
        expiresAt: Date.now() + 3600 * 1000,
      });
      mockKV.set('existing-session', JSON.stringify(existingSession));

      const session = await sessionManager.getSession('existing-session');
      
      expect(session).not.toBeNull();
      expect(session!.id).toBe('existing-session');
    });

    it('should return null and delete expired session', async () => {
      const expiredSession = createMockSession({
        id: 'expired-session',
        expiresAt: Date.now() - 1000, // Expired
      });
      mockKV.set('expired-session', JSON.stringify(expiredSession));

      const session = await sessionManager.getSession('expired-session');
      
      expect(session).toBeNull();
      expect(mockStorage.delete).toHaveBeenCalledWith('expired-session');
    });
  });

  describe('deleteSession', () => {
    it('should delete session from KV', async () => {
      const sessionId = 'session-to-delete';
      mockKV.set(sessionId, JSON.stringify(createMockSession({ id: sessionId })));

      const result = await sessionManager.deleteSession(sessionId);
      
      expect(result).toBe(true);
      expect(mockStorage.delete).toHaveBeenCalledWith(sessionId);
    });
  });

  describe('addMessage', () => {
    it('should add message to session history', async () => {
      const sessionId = 'test-session';
      const existingSession = createMockSession({ id: sessionId });
      mockKV.set(sessionId, JSON.stringify(existingSession));

      const message = {
        role: 'user' as const,
        content: 'Hello',
        timestamp: Date.now(),
      };

      const result = await sessionManager.addMessage(sessionId, message);
      
      expect(result).not.toBeNull();
      expect(mockStorage.put).toHaveBeenCalledWith(
        sessionId,
        expect.objectContaining({
          conversationHistory: expect.arrayContaining([
            expect.objectContaining({ content: 'Hello' }),
          ]),
        }),
        config.sessionTTLSeconds
      );
    });

    it('should apply sliding window when history exceeds max', async () => {
      const sessionId = 'test-session';
      const history = Array.from({ length: 25 }, (_, i) => ({
        role: 'user' as const,
        content: `Message ${i}`,
        timestamp: Date.now(),
      }));
      const existingSession = createMockSession({
        id: sessionId,
        conversationHistory: history,
      });
      mockKV.set(sessionId, JSON.stringify(existingSession));

      const newMessage = {
        role: 'user' as const,
        content: 'New message',
        timestamp: Date.now(),
      };

      await sessionManager.addMessage(sessionId, newMessage);

      // Verify sliding window was applied
      expect(mockStorage.put).toHaveBeenCalledWith(
        sessionId,
        expect.objectContaining({
          conversationHistory: expect.any(Array),
        }),
        config.sessionTTLSeconds
      );

      // The call should have trimmed history to max
      const putCall = (mockStorage.put as vi.Mock).mock.calls[0];
      expect(putCall[1].conversationHistory.length).toBeLessThanOrEqual(
        config.maxConversationHistory
      );
    });

    it('should return null for non-existent session', async () => {
      const result = await sessionManager.addMessage('non-existent', {
        role: 'user',
        content: 'test',
        timestamp: Date.now(),
      });
      
      expect(result).toBeNull();
    });
  });

  describe('addConversationTurn', () => {
    it('should add both user and assistant messages', async () => {
      const sessionId = 'test-session';
      mockKV.set(sessionId, JSON.stringify(createMockSession({ id: sessionId })));

      const result = await sessionManager.addConversationTurn(
        sessionId,
        'User message',
        'Assistant response'
      );

      expect(result).not.toBeNull();
      expect(mockStorage.put).toHaveBeenCalledWith(
        sessionId,
        expect.objectContaining({
          conversationHistory: expect.arrayContaining([
            expect.objectContaining({ role: 'user', content: 'User message' }),
            expect.objectContaining({ role: 'assistant', content: 'Assistant response' }),
          ]),
        }),
        config.sessionTTLSeconds
      );
    });
  });

  describe('getConversationHistory', () => {
    it('should return conversation history', async () => {
      const sessionId = 'test-session';
      const history = [
        { role: 'user' as const, content: 'Hello', timestamp: Date.now() },
        { role: 'assistant' as const, content: 'Hi!', timestamp: Date.now() },
      ];
      mockKV.set(sessionId, JSON.stringify(createMockSession({
        id: sessionId,
        conversationHistory: history,
      })));

      const result = await sessionManager.getConversationHistory(sessionId);
      
      expect(result).toHaveLength(2);
      expect(result[0].content).toBe('Hello');
      expect(result[1].content).toBe('Hi!');
    });

    it('should return empty array for non-existent session', async () => {
      const result = await sessionManager.getConversationHistory('non-existent');
      
      expect(result).toEqual([]);
    });

    it('should limit returned messages', async () => {
      const sessionId = 'test-session';
      const history = Array.from({ length: 10 }, (_, i) => ({
        role: 'user' as const,
        content: `Message ${i}`,
        timestamp: Date.now(),
      }));
      mockKV.set(sessionId, JSON.stringify(createMockSession({
        id: sessionId,
        conversationHistory: history,
      })));

      const result = await sessionManager.getConversationHistory(sessionId, 5);
      
      expect(result).toHaveLength(5);
      // Should return the last 5 messages
      expect(result[0].content).toBe('Message 5');
    });
  });

  describe('isValidSession', () => {
    it('should return true for valid session', async () => {
      const sessionId = 'valid-session';
      mockKV.set(sessionId, JSON.stringify(createMockSession({
        id: sessionId,
        expiresAt: Date.now() + 3600 * 1000,
      })));

      const result = await sessionManager.isValidSession(sessionId);
      
      expect(result).toBe(true);
    });

    it('should return false for non-existent session', async () => {
      const result = await sessionManager.isValidSession('non-existent');
      
      expect(result).toBe(false);
    });

    it('should return false for expired session', async () => {
      const sessionId = 'expired-session';
      mockKV.set(sessionId, JSON.stringify(createMockSession({
        id: sessionId,
        expiresAt: Date.now() - 1000,
      })));

      const result = await sessionManager.isValidSession(sessionId);
      
      expect(result).toBe(false);
    });
  });

  describe('clearHistory', () => {
    it('should clear conversation history', async () => {
      const sessionId = 'test-session';
      const history = [
        { role: 'user' as const, content: 'Hello', timestamp: Date.now() },
      ];
      mockKV.set(sessionId, JSON.stringify(createMockSession({
        id: sessionId,
        conversationHistory: history,
      })));

      const result = await sessionManager.clearHistory(sessionId);
      
      expect(result).toBe(true);
      expect(mockStorage.put).toHaveBeenCalledWith(
        sessionId,
        expect.objectContaining({ conversationHistory: [] }),
        config.sessionTTLSeconds
      );
    });

    it('should return false for non-existent session', async () => {
      const result = await sessionManager.clearHistory('non-existent');
      
      expect(result).toBe(false);
    });
  });
});
