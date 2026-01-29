/**
 * Metrics Collection
 * Collects and aggregates application metrics for monitoring
 */

import { MetricsData, RequestContext } from '../types';
import { Logger } from './logger';

export class MetricsCollector {
  private metrics: MetricsData;
  private readonly logger: Logger;
  private readonly flushIntervalMs = 60000; // Flush every minute
  private lastFlush: number;

  constructor(logger: Logger) {
    this.logger = logger;
    this.lastFlush = Date.now();
    this.metrics = this.createEmptyMetrics();
  }

  private createEmptyMetrics(): MetricsData {
    return {
      requestCount: 0,
      errorCount: 0,
      totalResponseTimeMs: 0,
      avgResponseTimeMs: 0,
      rateLimitHits: 0,
      aiProviderRequests: {
        anthropic: 0,
        openai: 0,
      },
      aiProviderErrors: {
        anthropic: 0,
        openai: 0,
      },
    };
  }

  // Record a request
  recordRequest(context: RequestContext): void {
    this.metrics.requestCount++;
  }

  // Record response time
  recordResponseTime(durationMs: number): void {
    this.metrics.totalResponseTimeMs += durationMs;
    this.metrics.avgResponseTimeMs =
      this.metrics.totalResponseTimeMs / this.metrics.requestCount;
  }

  // Record an error
  recordError(): void {
    this.metrics.errorCount++;
  }

  // Record rate limit hit
  recordRateLimitHit(): void {
    this.metrics.rateLimitHits++;
  }

  // Record AI provider request
  recordAIProviderRequest(provider: 'anthropic' | 'openai'): void {
    this.metrics.aiProviderRequests[provider]++;
  }

  // Record AI provider error
  recordAIProviderError(provider: 'anthropic' | 'openai'): void {
    this.metrics.aiProviderErrors[provider]++;
  }

  // Get current metrics snapshot
  getMetrics(): MetricsData {
    return { ...this.metrics };
  }

  // Get error rate
  getErrorRate(): number {
    if (this.metrics.requestCount === 0) return 0;
    return this.metrics.errorCount / this.metrics.requestCount;
  }

  // Check if metrics should be flushed
  shouldFlush(): boolean {
    return Date.now() - this.lastFlush >= this.flushIntervalMs;
  }

  // Flush metrics to logs and reset
  flush(context?: RequestContext): void {
    if (this.metrics.requestCount === 0) {
      return;
    }

    this.logger.info('Metrics flush', {
      period: {
        start: this.lastFlush,
        end: Date.now(),
        durationMs: Date.now() - this.lastFlush,
      },
      metrics: this.metrics,
      errorRate: this.getErrorRate(),
    }, context);

    // Reset metrics
    this.metrics = this.createEmptyMetrics();
    this.lastFlush = Date.now();
  }

  // Record complete request lifecycle
  recordRequestComplete(
    context: RequestContext,
    success: boolean,
    aiProvider?: 'anthropic' | 'openai'
  ): void {
    const durationMs = Date.now() - context.startTime;
    
    this.recordRequest(context);
    this.recordResponseTime(durationMs);
    
    if (!success) {
      this.recordError();
    }
    
    if (aiProvider) {
      this.recordAIProviderRequest(aiProvider);
    }

    // Log individual request metrics
    this.logger.debug('Request complete', {
      success,
      durationMs,
      aiProvider,
    }, context);

    // Auto-flush if interval exceeded
    if (this.shouldFlush()) {
      this.flush(context);
    }
  }
}

// Singleton pattern for metrics across requests
let metricsInstance: MetricsCollector | null = null;

export function getMetricsCollector(logger: Logger): MetricsCollector {
  if (!metricsInstance) {
    metricsInstance = new MetricsCollector(logger);
  }
  return metricsInstance;
}

// Reset metrics (for testing)
export function resetMetrics(): void {
  metricsInstance = null;
}
