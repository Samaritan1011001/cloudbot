/**
 * AI Provider Integration Tests
 * Tests AI provider interactions with mocked APIs
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AnthropicProvider } from '../../providers/anthropic';
import { OpenAIProvider } from '../../providers/openai';
import { AIProviderError } from '../../providers/ai-provider';

// Mock global fetch
const originalFetch = global.fetch;

describe('AnthropicProvider', () => {
  let provider: AnthropicProvider;
  
  beforeEach(() => {
    provider = new AnthropicProvider('test-api-key');
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('isAvailable', () => {
    it('should return true when API key is set', () => {
      expect(provider.isAvailable()).toBe(true);
    });

    it('should return false when API key is empty', () => {
      const emptyProvider = new AnthropicProvider('');
      expect(emptyProvider.isAvailable()).toBe(false);
    });
  });

  describe('generateResponse', () => {
    it('should make correct API request', async () => {
      const mockResponse = {
        id: 'msg_123',
        type: 'message',
        role: 'assistant',
        content: [{ type: 'text', text: 'Hello! How can I help you?' }],
        model: 'claude-3-sonnet-20240229',
        stop_reason: 'end_turn',
        usage: { input_tokens: 10, output_tokens: 20 },
      };

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await provider.generateResponse({
        messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        systemPrompt: 'You are a helpful assistant',
      });

      expect(result.content).toBe('Hello! How can I help you?');
      expect(result.model).toBe('claude-3-sonnet-20240229');
      expect(result.tokensUsed).toBe(30);
      
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.anthropic.com/v1/messages',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'x-api-key': 'test-api-key',
            'anthropic-version': '2023-06-01',
          }),
        })
      );
    });

    it('should throw AIProviderError on API error', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({
          type: 'error',
          error: { type: 'authentication_error', message: 'Invalid API key' },
        }),
      } as Response);

      await expect(
        provider.generateResponse({
          messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        })
      ).rejects.toThrow(AIProviderError);
    });

    it('should mark 5xx errors as retryable', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 503,
        text: async () => JSON.stringify({
          type: 'error',
          error: { type: 'overloaded', message: 'Server overloaded' },
        }),
      } as Response);

      try {
        await provider.generateResponse({
          messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        });
      } catch (error) {
        expect(error).toBeInstanceOf(AIProviderError);
        expect((error as AIProviderError).retryable).toBe(true);
      }
    });

    it('should mark 4xx errors as non-retryable', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => JSON.stringify({
          type: 'error',
          error: { type: 'invalid_request', message: 'Bad request' },
        }),
      } as Response);

      try {
        await provider.generateResponse({
          messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        });
      } catch (error) {
        expect(error).toBeInstanceOf(AIProviderError);
        expect((error as AIProviderError).retryable).toBe(false);
      }
    });

    it('should throw when not available', async () => {
      const emptyProvider = new AnthropicProvider('');
      
      await expect(
        emptyProvider.generateResponse({
          messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        })
      ).rejects.toThrow('Anthropic API key is not configured');
    });
  });
});

describe('OpenAIProvider', () => {
  let provider: OpenAIProvider;
  
  beforeEach(() => {
    provider = new OpenAIProvider('test-api-key');
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('isAvailable', () => {
    it('should return true when API key is set', () => {
      expect(provider.isAvailable()).toBe(true);
    });

    it('should return false when API key is empty', () => {
      const emptyProvider = new OpenAIProvider('');
      expect(emptyProvider.isAvailable()).toBe(false);
    });
  });

  describe('generateResponse', () => {
    it('should make correct API request', async () => {
      const mockResponse = {
        id: 'chatcmpl-123',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4-turbo-preview',
        choices: [{
          index: 0,
          message: { role: 'assistant', content: 'Hello! How can I assist you?' },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 10, completion_tokens: 15, total_tokens: 25 },
      };

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      const result = await provider.generateResponse({
        messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        systemPrompt: 'You are a helpful assistant',
      });

      expect(result.content).toBe('Hello! How can I assist you?');
      expect(result.model).toBe('gpt-4-turbo-preview');
      expect(result.tokensUsed).toBe(25);
      
      expect(global.fetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-api-key',
          }),
        })
      );
    });

    it('should include system prompt in messages', async () => {
      const mockResponse = {
        id: 'chatcmpl-123',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4-turbo-preview',
        choices: [{
          index: 0,
          message: { role: 'assistant', content: 'Response' },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      };

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      await provider.generateResponse({
        messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        systemPrompt: 'You are a helpful assistant',
      });

      const fetchCall = (global.fetch as vi.Mock).mock.calls[0];
      const body = JSON.parse(fetchCall[1].body);
      
      expect(body.messages[0]).toEqual({
        role: 'system',
        content: 'You are a helpful assistant',
      });
    });

    it('should throw AIProviderError on API error', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({
          error: { message: 'Invalid API key', type: 'invalid_api_key', code: null },
        }),
      } as Response);

      await expect(
        provider.generateResponse({
          messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        })
      ).rejects.toThrow(AIProviderError);
    });

    it('should handle rate limit errors', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => JSON.stringify({
          error: { message: 'Rate limit exceeded', type: 'rate_limit_error', code: null },
        }),
      } as Response);

      try {
        await provider.generateResponse({
          messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
        });
      } catch (error) {
        expect(error).toBeInstanceOf(AIProviderError);
        expect((error as AIProviderError).retryable).toBe(true);
        expect((error as AIProviderError).statusCode).toBe(429);
      }
    });
  });
});

describe('Retry Logic', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('should retry on retryable errors', async () => {
    let callCount = 0;
    
    global.fetch = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount < 3) {
        return {
          ok: false,
          status: 503,
          text: async () => JSON.stringify({
            type: 'error',
            error: { type: 'overloaded', message: 'Server overloaded' },
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          id: 'msg_123',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success!' }],
          model: 'claude-3-sonnet-20240229',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      } as Response;
    });

    const provider = new AnthropicProvider('test-api-key');
    const result = await provider.generateResponse({
      messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
    });

    expect(result.content).toBe('Success!');
    expect(callCount).toBe(3);
  }, 15000);

  it('should not retry non-retryable errors', async () => {
    let callCount = 0;
    
    global.fetch = vi.fn().mockImplementation(async () => {
      callCount++;
      return {
        ok: false,
        status: 401,
        text: async () => JSON.stringify({
          type: 'error',
          error: { type: 'authentication_error', message: 'Invalid API key' },
        }),
      } as Response;
    });

    const provider = new AnthropicProvider('test-api-key');
    
    await expect(
      provider.generateResponse({
        messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
      })
    ).rejects.toThrow();

    // Should only be called once (no retries for auth errors)
    expect(callCount).toBe(1);
  });
});
