/**
 * Session Manager
 * Handles session lifecycle including creation, retrieval, and cleanup
 */

import { SessionData, ChatMessage, WorkerConfig, Env } from '../types';
import { KVStorage, createKVStorage } from './kv-storage';
import { Logger } from '../utils/logger';

/**
 * Generate a UUID v4
 */
function generateUUID(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  
  // Set version (4) and variant (RFC 4122)
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  
  return [
    hex.substring(0, 8),
    hex.substring(8, 12),
    hex.substring(12, 16),
    hex.substring(16, 20),
    hex.substring(20, 32),
  ].join('-');
}

export class SessionManager {
  private readonly storage: KVStorage;
  private readonly config: WorkerConfig;
  private readonly logger: Logger;

  constructor(storage: KVStorage, config: WorkerConfig, logger: Logger) {
    this.storage = storage;
    this.config = config;
    this.logger = logger;
  }

  /**
   * Create a new session
   */
  async createSession(metadata?: { userAgent?: string; ipHash?: string }): Promise<SessionData> {
    const now = Date.now();
    const sessionId = generateUUID();
    
    const session: SessionData = {
      id: sessionId,
      createdAt: now,
      lastAccessedAt: now,
      expiresAt: now + this.config.sessionTTLSeconds * 1000,
      conversationHistory: [],
      metadata: metadata || {},
    };

    const success = await this.storage.put(
      sessionId,
      session,
      this.config.sessionTTLSeconds
    );

    if (!success) {
      throw new Error('Failed to create session');
    }

    this.logger.info('Session created', { sessionId, expiresAt: session.expiresAt });
    return session;
  }

  /**
   * Get a session by ID
   */
  async getSession(sessionId: string): Promise<SessionData | null> {
    const session = await this.storage.get(sessionId);
    
    if (!session) {
      this.logger.debug('Session not found', { sessionId });
      return null;
    }

    // Check if session is expired
    if (session.expiresAt < Date.now()) {
      this.logger.debug('Session expired', { sessionId });
      await this.deleteSession(sessionId);
      return null;
    }

    return session;
  }

  /**
   * Update session's last accessed time
   */
  async touchSession(sessionId: string): Promise<SessionData | null> {
    const session = await this.getSession(sessionId);
    
    if (!session) {
      return null;
    }

    const now = Date.now();
    session.lastAccessedAt = now;
    session.expiresAt = now + this.config.sessionTTLSeconds * 1000;

    const success = await this.storage.put(
      sessionId,
      session,
      this.config.sessionTTLSeconds
    );

    if (!success) {
      this.logger.warn('Failed to update session', { sessionId });
    }

    return session;
  }

  /**
   * Delete a session
   */
  async deleteSession(sessionId: string): Promise<boolean> {
    const success = await this.storage.delete(sessionId);
    
    if (success) {
      this.logger.info('Session deleted', { sessionId });
    }

    return success;
  }

  /**
   * Add a message to session conversation history
   */
  async addMessage(
    sessionId: string,
    message: ChatMessage
  ): Promise<SessionData | null> {
    const session = await this.getSession(sessionId);
    
    if (!session) {
      return null;
    }

    // Add message to history
    session.conversationHistory.push(message);

    // Apply sliding window to limit history size
    if (session.conversationHistory.length > this.config.maxConversationHistory) {
      session.conversationHistory = session.conversationHistory.slice(
        -this.config.maxConversationHistory
      );
    }

    // Update timestamps
    const now = Date.now();
    session.lastAccessedAt = now;
    session.expiresAt = now + this.config.sessionTTLSeconds * 1000;

    const success = await this.storage.put(
      sessionId,
      session,
      this.config.sessionTTLSeconds
    );

    if (!success) {
      this.logger.warn('Failed to add message to session', { sessionId });
      return null;
    }

    return session;
  }

  /**
   * Add both user message and assistant response to history
   */
  async addConversationTurn(
    sessionId: string,
    userMessage: string,
    assistantResponse: string
  ): Promise<SessionData | null> {
    const session = await this.getSession(sessionId);
    
    if (!session) {
      return null;
    }

    const now = Date.now();

    // Add user message
    session.conversationHistory.push({
      role: 'user',
      content: userMessage,
      timestamp: now,
    });

    // Add assistant response
    session.conversationHistory.push({
      role: 'assistant',
      content: assistantResponse,
      timestamp: now,
    });

    // Apply sliding window
    if (session.conversationHistory.length > this.config.maxConversationHistory) {
      session.conversationHistory = session.conversationHistory.slice(
        -this.config.maxConversationHistory
      );
    }

    // Update timestamps
    session.lastAccessedAt = now;
    session.expiresAt = now + this.config.sessionTTLSeconds * 1000;

    const success = await this.storage.put(
      sessionId,
      session,
      this.config.sessionTTLSeconds
    );

    if (!success) {
      this.logger.warn('Failed to update session with conversation turn', { sessionId });
      return null;
    }

    return session;
  }

  /**
   * Get conversation history for context building
   */
  async getConversationHistory(
    sessionId: string,
    maxMessages?: number
  ): Promise<ChatMessage[]> {
    const session = await this.getSession(sessionId);
    
    if (!session) {
      return [];
    }

    const limit = maxMessages || this.config.maxConversationHistory;
    return session.conversationHistory.slice(-limit);
  }

  /**
   * Clear conversation history but keep session
   */
  async clearHistory(sessionId: string): Promise<boolean> {
    const session = await this.getSession(sessionId);
    
    if (!session) {
      return false;
    }

    session.conversationHistory = [];
    session.lastAccessedAt = Date.now();

    return await this.storage.put(
      sessionId,
      session,
      this.config.sessionTTLSeconds
    );
  }

  /**
   * Check if session exists and is valid
   */
  async isValidSession(sessionId: string): Promise<boolean> {
    const session = await this.getSession(sessionId);
    return session !== null;
  }
}

/**
 * Create session manager instance
 */
export function createSessionManager(
  env: Env,
  config: WorkerConfig,
  logger: Logger
): SessionManager {
  const storage = createKVStorage(env, logger);
  return new SessionManager(storage, config, logger);
}
