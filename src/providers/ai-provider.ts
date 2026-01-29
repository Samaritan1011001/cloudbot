/**
 * AI Provider Abstraction Interface
 * Defines the contract for AI provider implementations
 */

import { AIProviderRequest, AIProviderResponse, ChatMessage } from '../types';

/**
 * Abstract interface for AI providers
 */
export interface AIProvider {
  readonly name: string;
  readonly model: string;
  
  /**
   * Generate a response from the AI provider
   */
  generateResponse(request: AIProviderRequest): Promise<AIProviderResponse>;
  
  /**
   * Check if the provider is available/configured
   */
  isAvailable(): boolean;
}

/**
 * Configuration for exponential backoff retry
 */
export interface RetryConfig {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
};

/**
 * Sleep utility for retry delays
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute a function with exponential backoff retry
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig = DEFAULT_RETRY_CONFIG
): Promise<T> {
  let lastError: Error | null = null;
  let delay = config.initialDelayMs;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // Don't retry on the last attempt
      if (attempt === config.maxRetries) {
        break;
      }
      
      // Check if error is retryable
      if (!isRetryableError(error)) {
        throw lastError;
      }
      
      // Wait before retrying
      await sleep(delay);
      
      // Increase delay with exponential backoff
      delay = Math.min(delay * config.backoffMultiplier, config.maxDelayMs);
    }
  }

  throw lastError || new Error('Retry failed');
}

/**
 * Check if an error is retryable
 */
function isRetryableError(error: unknown): boolean {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    
    // Retryable errors
    if (
      message.includes('rate limit') ||
      message.includes('timeout') ||
      message.includes('network') ||
      message.includes('503') ||
      message.includes('502') ||
      message.includes('500') ||
      message.includes('overloaded')
    ) {
      return true;
    }
    
    // Non-retryable errors
    if (
      message.includes('invalid api key') ||
      message.includes('authentication') ||
      message.includes('authorization') ||
      message.includes('invalid request') ||
      message.includes('400') ||
      message.includes('401') ||
      message.includes('403')
    ) {
      return false;
    }
  }
  
  // Default to retrying unknown errors
  return true;
}

/**
 * Format messages for AI provider consumption
 */
export function formatMessagesForProvider(
  messages: ChatMessage[],
  maxMessages: number = 20
): ChatMessage[] {
  // Apply sliding window to limit history
  const recentMessages = messages.slice(-maxMessages);
  
  return recentMessages.map((msg) => ({
    role: msg.role,
    content: msg.content.trim(),
    timestamp: msg.timestamp,
  }));
}

/**
 * AI Provider Error class
 */
export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: string,
    public readonly statusCode?: number,
    public readonly retryable: boolean = true
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}
