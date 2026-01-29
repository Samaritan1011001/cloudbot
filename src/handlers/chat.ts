/**
 * Chat Handler
 * Handles the main chat endpoint for AI interactions
 */

import { 
  Env, 
  ChatResponse, 
  RequestContext, 
  WorkerConfig,
  ChatMessage,
  AIProviderRequest 
} from '../types';
import { SessionManager, createSessionManager } from '../session/session-manager';
import { Logger } from '../utils/logger';
import { MetricsCollector, getMetricsCollector } from '../utils/metrics';
import { createErrorResponse, AppError } from '../middleware/error-handler';
import { ValidatedChatRequest, validateChatRequest } from '../middleware/validation';
import { getSystemPrompt } from '../config';
import { 
  AIProvider, 
  createAnthropicProvider, 
  createOpenAIProvider,
  AIProviderError 
} from '../providers';

/**
 * Get AI provider based on configuration and request
 */
function getAIProvider(
  env: Env,
  config: WorkerConfig,
  requestedProvider?: 'anthropic' | 'openai'
): AIProvider {
  const providerName = requestedProvider || config.defaultAIProvider;

  if (providerName === 'anthropic') {
    const provider = createAnthropicProvider(env.ANTHROPIC_API_KEY);
    if (!provider || !provider.isAvailable()) {
      throw new AppError(
        'AI_PROVIDER_ERROR',
        'Anthropic provider is not configured',
        502
      );
    }
    return provider;
  }

  if (providerName === 'openai') {
    const provider = createOpenAIProvider(env.OPENAI_API_KEY);
    if (!provider || !provider.isAvailable()) {
      throw new AppError(
        'AI_PROVIDER_ERROR',
        'OpenAI provider is not configured',
        502
      );
    }
    return provider;
  }

  throw new AppError(
    'INVALID_PROVIDER',
    `Unknown AI provider: ${providerName}`,
    400
  );
}

/**
 * Build conversation context from session history
 */
function buildConversationContext(
  history: ChatMessage[],
  maxMessages: number
): ChatMessage[] {
  // Apply sliding window to get recent messages
  const recentHistory = history.slice(-maxMessages);
  
  return recentHistory.map((msg) => ({
    role: msg.role,
    content: msg.content,
    timestamp: msg.timestamp,
  }));
}

/**
 * Handle POST /chat - Process chat message
 */
export async function handleChat(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  config: WorkerConfig,
  logger: Logger
): Promise<Response> {
  const startTime = Date.now();
  const metrics = getMetricsCollector(logger);
  
  // Validate request
  const validation = await validateChatRequest(request, config.maxMessageLength);
  if (!validation.valid) {
    return validation.error;
  }
  
  const chatRequest = validation.data;
  const sessionManager = createSessionManager(env, config, logger);

  try {
    // Get or create session
    let sessionId = chatRequest.sessionId;
    let session;
    
    if (sessionId) {
      session = await sessionManager.getSession(sessionId);
      if (!session) {
        // Session doesn't exist or expired, create new one
        logger.debug('Session not found, creating new session', { sessionId }, context);
        session = await sessionManager.createSession({
          userAgent: context.userAgent,
        });
        sessionId = session.id;
      }
    } else {
      // No session ID provided, create new session
      session = await sessionManager.createSession({
        userAgent: context.userAgent,
      });
      sessionId = session.id;
    }

    // Update context with session ID
    context.sessionId = sessionId;

    // Get AI provider
    const provider = getAIProvider(env, config, chatRequest.provider);
    
    logger.debug('Processing chat request', {
      sessionId,
      provider: provider.name,
      messageLength: chatRequest.message.length,
    }, context);

    // Build conversation context
    const conversationHistory = buildConversationContext(
      session.conversationHistory,
      config.maxConversationHistory - 2 // Leave room for new user message and response
    );

    // Add current user message
    const userMessage: ChatMessage = {
      role: 'user',
      content: chatRequest.message,
      timestamp: Date.now(),
    };
    conversationHistory.push(userMessage);

    // Prepare AI request
    const aiRequest: AIProviderRequest = {
      messages: conversationHistory,
      systemPrompt: getSystemPrompt(),
      maxTokens: 1024,
      temperature: 0.7,
    };

    // Generate response
    metrics.recordAIProviderRequest(provider.name as 'anthropic' | 'openai');
    
    let aiResponse;
    try {
      aiResponse = await provider.generateResponse(aiRequest);
    } catch (error) {
      metrics.recordAIProviderError(provider.name as 'anthropic' | 'openai');
      
      if (error instanceof AIProviderError) {
        logger.error('AI provider error', error, {
          provider: error.provider,
          statusCode: error.statusCode,
        }, context);
        
        throw new AppError(
          'AI_PROVIDER_ERROR',
          `AI provider error: ${error.message}`,
          502,
          { provider: error.provider }
        );
      }
      throw error;
    }

    // Update session with conversation turn
    await sessionManager.addConversationTurn(
      sessionId,
      chatRequest.message,
      aiResponse.content
    );

    const responseTimeMs = Date.now() - startTime;

    // Build response
    const chatResponse: ChatResponse = {
      success: true,
      sessionId,
      response: aiResponse.content,
      timestamp: Date.now(),
      metadata: {
        provider: provider.name,
        model: aiResponse.model,
        tokensUsed: aiResponse.tokensUsed,
        responseTimeMs,
      },
    };

    logger.info('Chat response generated', {
      sessionId,
      provider: provider.name,
      responseTimeMs,
      tokensUsed: aiResponse.tokensUsed,
    }, context);

    // Record metrics
    metrics.recordRequestComplete(context, true, provider.name as 'anthropic' | 'openai');

    return new Response(JSON.stringify(chatResponse), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': context.requestId,
        'X-Response-Time': String(responseTimeMs),
      },
    });

  } catch (error) {
    metrics.recordError();
    
    if (error instanceof AppError) {
      throw error;
    }

    logger.error('Chat processing failed', error, {}, context);
    throw new AppError(
      'INTERNAL_ERROR',
      'Failed to process chat request',
      500
    );
  }
}
