/**
 * Encryption Utility
 * Provides AES-GCM encryption for session data stored in KV
 */

import { EncryptedSessionData } from '../types';

const ALGORITHM = 'AES-GCM';
const IV_LENGTH = 12; // 96 bits for GCM
const TAG_LENGTH = 128; // bits

/**
 * Convert hex string to Uint8Array
 */
function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Convert Uint8Array to hex string
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Convert string to Uint8Array
 */
function stringToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

/**
 * Convert Uint8Array to string
 */
function bytesToString(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

/**
 * Import encryption key from hex string
 */
async function importKey(keyHex: string): Promise<CryptoKey> {
  const keyBytes = hexToBytes(keyHex);
  
  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: ALGORITHM },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Generate a random IV
 */
function generateIV(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(IV_LENGTH));
}

/**
 * Encrypt data using AES-GCM
 */
export async function encrypt(
  data: string,
  encryptionKeyHex: string
): Promise<EncryptedSessionData> {
  const key = await importKey(encryptionKeyHex);
  const iv = generateIV();
  const dataBytes = stringToBytes(data);

  const encrypted = await crypto.subtle.encrypt(
    {
      name: ALGORITHM,
      iv,
      tagLength: TAG_LENGTH,
    },
    key,
    dataBytes
  );

  return {
    iv: bytesToHex(iv),
    data: bytesToHex(new Uint8Array(encrypted)),
    compressed: false,
  };
}

/**
 * Decrypt data using AES-GCM
 */
export async function decrypt(
  encryptedData: EncryptedSessionData,
  encryptionKeyHex: string
): Promise<string> {
  const key = await importKey(encryptionKeyHex);
  const iv = hexToBytes(encryptedData.iv);
  const data = hexToBytes(encryptedData.data);

  const decrypted = await crypto.subtle.decrypt(
    {
      name: ALGORITHM,
      iv,
      tagLength: TAG_LENGTH,
    },
    key,
    data
  );

  return bytesToString(new Uint8Array(decrypted));
}

/**
 * Generate a new encryption key (32 bytes = 256 bits for AES-256)
 */
export function generateEncryptionKey(): string {
  const key = crypto.getRandomValues(new Uint8Array(32));
  return bytesToHex(key);
}

/**
 * Validate encryption key format
 */
export function validateEncryptionKey(keyHex: string): boolean {
  // Must be 64 hex characters (32 bytes)
  return /^[a-fA-F0-9]{64}$/.test(keyHex);
}

/**
 * Hash sensitive data (for logging/comparison without exposing actual value)
 */
export async function hashData(data: string): Promise<string> {
  const dataBytes = stringToBytes(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBytes);
  return bytesToHex(new Uint8Array(hashBuffer)).substring(0, 16);
}
