/**
 * Health Check Handler
 * Returns system status and health information
 */

import { Env, HealthResponse, RequestContext, WorkerConfig } from '../types';
import { APP_VERSION } from '../config';
import { Logger } from '../utils/logger';

/**
 * Check KV namespace availability
 */
async function checkKVHealth(kv: KVNamespace): Promise<boolean> {
  try {
    // Try to read a non-existent key to verify KV is accessible
    await kv.get('__health_check__');
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if Anthropic API key is configured
 */
function checkAnthropicAvailable(env: Env): boolean {
  return !!env.ANTHROPIC_API_KEY;
}

/**
 * Check if OpenAI API key is configured
 */
function checkOpenAIAvailable(env: Env): boolean {
  return !!env.OPENAI_API_KEY;
}

/**
 * Handle health check request
 */
export async function handleHealthCheck(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  context: RequestContext,
  config: WorkerConfig,
  logger: Logger
): Promise<Response> {
  const checks = {
    kv: await checkKVHealth(env.SESSIONS),
    anthropic: checkAnthropicAvailable(env),
    openai: checkOpenAIAvailable(env),
  };

  // Determine overall status
  let status: HealthResponse['status'] = 'healthy';
  
  if (!checks.kv) {
    status = 'unhealthy';
  } else if (!checks[config.defaultAIProvider]) {
    status = 'degraded';
  }

  const response: HealthResponse = {
    status,
    timestamp: Date.now(),
    version: APP_VERSION,
    environment: config.environment,
    checks,
  };

  logger.debug('Health check completed', { status, checks }, context);

  const statusCode = status === 'unhealthy' ? 503 : 200;

  return new Response(JSON.stringify(response), {
    status: statusCode,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': context.requestId,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
