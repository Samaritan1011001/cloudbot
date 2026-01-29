/**
 * OpenAI API Client
 * Implements the AI Provider interface for OpenAI GPT models
 */

import { AIProviderRequest, AIProviderResponse } from '../types';
import { AIProvider, AIProviderError, withRetry } from './ai-provider';

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4-turbo-preview';
const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.7;

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIRequest {
  model: string;
  messages: OpenAIMessage[];
  max_tokens?: number;
  temperature?: number;
}

interface OpenAIResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: 'assistant';
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIError {
  error: {
    message: string;
    type: string;
    code: string | null;
  };
}

export class OpenAIProvider implements AIProvider {
  readonly name = 'openai';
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
        'OpenAI API key is not configured',
        this.name,
        undefined,
        false
      );
    }

    // Convert messages to OpenAI format
    const messages: OpenAIMessage[] = [];

    // Add system prompt if provided
    if (request.systemPrompt) {
      messages.push({
        role: 'system',
        content: request.systemPrompt,
      });
    }

    // Add conversation messages
    for (const msg of request.messages) {
      messages.push({
        role: msg.role as 'system' | 'user' | 'assistant',
        content: msg.content,
      });
    }

    const openaiRequest: OpenAIRequest = {
      model: this.model,
      messages,
      max_tokens: request.maxTokens || DEFAULT_MAX_TOKENS,
      temperature: request.temperature || DEFAULT_TEMPERATURE,
    };

    // Execute with retry
    const response = await withRetry(() => this.makeRequest(openaiRequest));

    return {
      content: response.choices[0]?.message?.content || '',
      model: response.model,
      tokensUsed: response.usage?.total_tokens,
      finishReason: response.choices[0]?.finish_reason,
    };
  }

  private async makeRequest(request: OpenAIRequest): Promise<OpenAIResponse> {
    const response = await fetch(OPENAI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      let errorMessage: string;
      
      try {
        const errorJson: OpenAIError = JSON.parse(errorBody);
        errorMessage = errorJson.error?.message || errorBody;
      } catch {
        errorMessage = errorBody;
      }

      const retryable = response.status >= 500 || response.status === 429;
      throw new AIProviderError(
        `OpenAI API error: ${errorMessage}`,
        this.name,
        response.status,
        retryable
      );
    }

    const data: OpenAIResponse = await response.json();
    return data;
  }
}

/**
 * Create an OpenAI provider instance
 */
export function createOpenAIProvider(
  apiKey: string | undefined,
  model?: string
): OpenAIProvider | null {
  if (!apiKey) {
    return null;
  }
  return new OpenAIProvider(apiKey, model);
}
