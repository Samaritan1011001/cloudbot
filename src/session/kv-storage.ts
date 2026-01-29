/**
 * KV Storage Operations
 * Handles KV namespace operations with encryption and compression
 */

import { Env, SessionData, EncryptedSessionData } from '../types';
import { encrypt, decrypt, validateEncryptionKey } from '../utils/encryption';
import { compress, decompress, shouldCompress } from '../utils/compression';
import { Logger } from '../utils/logger';

export interface KVStorageOptions {
  encryptionKey?: string;
  enableCompression?: boolean;
}

export class KVStorage {
  private readonly kv: KVNamespace;
  private readonly encryptionKey?: string;
  private readonly enableCompression: boolean;
  private readonly logger: Logger;

  constructor(
    kv: KVNamespace,
    logger: Logger,
    options: KVStorageOptions = {}
  ) {
    this.kv = kv;
    this.logger = logger;
    this.enableCompression = options.enableCompression ?? true;
    
    // Validate encryption key if provided
    if (options.encryptionKey) {
      if (validateEncryptionKey(options.encryptionKey)) {
        this.encryptionKey = options.encryptionKey;
      } else {
        this.logger.warn('Invalid encryption key format, encryption disabled');
      }
    }
  }

  /**
   * Get session data from KV
   */
  async get(sessionId: string): Promise<SessionData | null> {
    try {
      const rawData = await this.kv.get(sessionId);
      
      if (!rawData) {
        return null;
      }

      // Parse the stored data
      let data: SessionData | EncryptedSessionData;
      try {
        data = JSON.parse(rawData);
      } catch {
        this.logger.warn('Failed to parse session data', { sessionId });
        return null;
      }

      // Check if data is encrypted
      if (this.isEncryptedData(data)) {
        if (!this.encryptionKey) {
          this.logger.error('Encrypted data found but no encryption key available', undefined, { sessionId });
          return null;
        }

        // Decrypt the data
        let decryptedJson = await decrypt(data, this.encryptionKey);
        
        // Decompress if necessary
        if (data.compressed) {
          decryptedJson = await decompress(decryptedJson);
        }

        return JSON.parse(decryptedJson) as SessionData;
      }

      return data as SessionData;
    } catch (error) {
      this.logger.error('Error reading from KV', error, { sessionId });
      return null;
    }
  }

  /**
   * Put session data into KV
   */
  async put(
    sessionId: string,
    data: SessionData,
    ttlSeconds?: number
  ): Promise<boolean> {
    try {
      let jsonData = JSON.stringify(data);
      let storedData: string;
      let compressed = false;

      // Compress if beneficial
      if (this.enableCompression && shouldCompress(jsonData)) {
        jsonData = await compress(jsonData);
        compressed = true;
      }

      // Encrypt if key is available
      if (this.encryptionKey) {
        const encryptedData = await encrypt(jsonData, this.encryptionKey);
        encryptedData.compressed = compressed;
        storedData = JSON.stringify(encryptedData);
      } else {
        storedData = compressed ? JSON.stringify({ compressed, data: jsonData }) : JSON.stringify(data);
      }

      // Build KV options
      const options: KVNamespacePutOptions = {};
      if (ttlSeconds) {
        options.expirationTtl = ttlSeconds;
      }

      await this.kv.put(sessionId, storedData, options);
      return true;
    } catch (error) {
      this.logger.error('Error writing to KV', error, { sessionId });
      return false;
    }
  }

  /**
   * Delete session data from KV
   */
  async delete(sessionId: string): Promise<boolean> {
    try {
      await this.kv.delete(sessionId);
      return true;
    } catch (error) {
      this.logger.error('Error deleting from KV', error, { sessionId });
      return false;
    }
  }

  /**
   * Check if session exists
   */
  async exists(sessionId: string): Promise<boolean> {
    try {
      const metadata = await this.kv.getWithMetadata(sessionId);
      return metadata.value !== null;
    } catch {
      return false;
    }
  }

  /**
   * List sessions (with optional prefix)
   */
  async list(prefix?: string, limit: number = 100): Promise<string[]> {
    try {
      const options: KVNamespaceListOptions = { limit };
      if (prefix) {
        options.prefix = prefix;
      }

      const result = await this.kv.list(options);
      return result.keys.map((key) => key.name);
    } catch (error) {
      this.logger.error('Error listing KV keys', error, { prefix });
      return [];
    }
  }

  /**
   * Check if data is encrypted format
   */
  private isEncryptedData(data: unknown): data is EncryptedSessionData {
    if (typeof data !== 'object' || data === null) {
      return false;
    }
    const obj = data as Record<string, unknown>;
    return 'iv' in obj && 'data' in obj && typeof obj.iv === 'string' && typeof obj.data === 'string';
  }
}

/**
 * Create KV storage instance
 */
export function createKVStorage(
  env: Env,
  logger: Logger
): KVStorage {
  return new KVStorage(env.SESSIONS, logger, {
    encryptionKey: env.ENCRYPTION_KEY,
    enableCompression: true,
  });
}
