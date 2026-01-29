/**
 * Anthropic Claude API Client
 * Implements the AI Provider interface for Claude
 */

import { AIProviderRequest, AIProviderResponse } from '../types';
import { AIProvider, AIProviderError, withRetry } from './ai-provider';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = 'claude-3-sonnet-20240229';
const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.7;

interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AnthropicRequest {
  model: string;
  max_tokens: number;
  messages: AnthropicMessage[];
  system?: string;
  temperature?: number;
}

interface AnthropicResponse {
  id: string;
  type: 'message';
  role: 'assistant';
  content: Array<{
    type: 'text';
    text: string;
  }>;
  model: string;
  stop_reason: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

interface AnthropicError {
  type: 'error';
  error: {
    type: string;
    message: string;
  };
}

export class AnthropicProvider implements AIProvider {
  readonly name = 'anthropic';
  readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string, model: string = DEFAULT_MODEL) {
    this.apiKey = apiKey;
    this.model = model;
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  async generateResponse(request: AIProviderRequest): Promise<AIProviderResponse> {
    if (!this.isAvailable()) {
      throw new AIProviderError(
        'Anthropic API key is not configured',
        this.name,
        undefined,
        false
      );
    }

    // Convert messages to Anthropic format (filter out system messages)
    const messages: AnthropicMessage[] = request.messages
      .filter((msg) => msg.role !== 'system')
      .map((msg) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      }));

    const anthropicRequest: AnthropicRequest = {
      model: this.model,
      max_tokens: request.maxTokens || DEFAULT_MAX_TOKENS,
      messages,
      temperature: request.temperature || DEFAULT_TEMPERATURE,
    };

    // Add system prompt if provided
    if (request.systemPrompt) {
      anthropicRequest.system = request.systemPrompt;
    }

    // Execute with retry
    const response = await withRetry(() => this.makeRequest(anthropicRequest));

    return {
      content: response.content[0]?.text || '',
      model: response.model,
      tokensUsed: response.usage.input_tokens + response.usage.output_tokens,
      finishReason: response.stop_reason,
    };
  }

  private async makeRequest(request: AnthropicRequest): Promise<AnthropicResponse> {
    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      let errorMessage: string;
      
      try {
        const errorJson: AnthropicError = JSON.parse(errorBody);
        errorMessage = errorJson.error?.message || errorBody;
      } catch {
        errorMessage = errorBody;
      }

      const retryable = response.status >= 500 || response.status === 429;
      throw new AIProviderError(
        `Anthropic API error: ${errorMessage}`,
        this.name,
        response.status,
        retryable
      );
    }

    const data: AnthropicResponse = await response.json();
    return data;
  }
}

/**
 * Create an Anthropic provider instance
 */
export function createAnthropicProvider(
  apiKey: string | undefined,
  model?: string
): AnthropicProvider | null {
  if (!apiKey) {
    return null;
  }
  return new AnthropicProvider(apiKey, model);
}
