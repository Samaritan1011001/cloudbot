/**
 * Structured Logging Utility
 * Provides consistent logging with sanitization of sensitive data
 */

import { LogEntry, RequestContext, WorkerConfig } from '../types';

// Sensitive field patterns to redact
const SENSITIVE_PATTERNS = [
  /api[_-]?key/i,
  /auth(orization)?/i,
  /bearer/i,
  /password/i,
  /secret/i,
  /token/i,
  /credential/i,
  /private/i,
];

// Log level priorities
const LOG_LEVELS: Record<LogEntry['level'], number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export class Logger {
  private readonly minLevel: number;
  private readonly environment: string;

  constructor(config: WorkerConfig) {
    this.minLevel = LOG_LEVELS[config.logLevel];
    this.environment = config.environment;
  }

  debug(message: string, data?: Record<string, unknown>, context?: RequestContext): void {
    this.log('debug', message, data, context);
  }

  info(message: string, data?: Record<string, unknown>, context?: RequestContext): void {
    this.log('info', message, data, context);
  }

  warn(message: string, data?: Record<string, unknown>, context?: RequestContext): void {
    this.log('warn', message, data, context);
  }

  error(
    message: string,
    error?: Error | unknown,
    data?: Record<string, unknown>,
    context?: RequestContext
  ): void {
    const errorData: Record<string, unknown> = { ...data };
    
    if (error instanceof Error) {
      errorData.errorName = error.name;
      errorData.errorMessage = error.message;
      errorData.errorStack = this.sanitizeStackTrace(error.stack);
    } else if (error) {
      errorData.error = String(error);
    }
    
    this.log('error', message, errorData, context);
  }

  private log(
    level: LogEntry['level'],
    message: string,
    data?: Record<string, unknown>,
    context?: RequestContext
  ): void {
    if (LOG_LEVELS[level] < this.minLevel) {
      return;
    }

    const entry: LogEntry = {
      level,
      timestamp: Date.now(),
      requestId: context?.requestId || 'system',
      message,
      data: data ? this.sanitizeData(data) : undefined,
    };

    // Add request context if available
    if (context) {
      entry.data = {
        ...entry.data,
        path: context.path,
        method: context.method,
        ip: this.hashIP(context.ip),
        durationMs: Date.now() - context.startTime,
      };
    }

    // Output as structured JSON for Cloudflare logs
    const output = JSON.stringify({
      ...entry,
      env: this.environment,
    });

    // Use appropriate console method
    switch (level) {
      case 'debug':
        console.debug(output);
        break;
      case 'info':
        console.info(output);
        break;
      case 'warn':
        console.warn(output);
        break;
      case 'error':
        console.error(output);
        break;
    }
  }

  // Recursively sanitize sensitive data
  private sanitizeData(data: Record<string, unknown>): Record<string, unknown> {
    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(data)) {
      if (this.isSensitiveKey(key)) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'string') {
        sanitized[key] = this.sanitizeString(value);
      } else if (typeof value === 'object' && value !== null) {
        if (Array.isArray(value)) {
          sanitized[key] = value.map((item) =>
            typeof item === 'object' && item !== null
              ? this.sanitizeData(item as Record<string, unknown>)
              : typeof item === 'string'
                ? this.sanitizeString(item)
                : item
          );
        } else {
          sanitized[key] = this.sanitizeData(value as Record<string, unknown>);
        }
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  private isSensitiveKey(key: string): boolean {
    return SENSITIVE_PATTERNS.some((pattern) => pattern.test(key));
  }

  private sanitizeString(value: string): string {
    // Truncate very long strings
    if (value.length > 1000) {
      return value.substring(0, 1000) + '... [truncated]';
    }
    return value;
  }

  private sanitizeStackTrace(stack?: string): string | undefined {
    if (!stack) return undefined;
    // Remove file paths that might expose internal structure
    return stack
      .split('\n')
      .slice(0, 5)
      .map((line) => line.replace(/\/[^\s]+\//g, '/.../')).join('\n');
  }

  // Hash IP addresses for privacy
  private hashIP(ip: string): string {
    // Simple hash for logging - not cryptographic
    let hash = 0;
    for (let i = 0; i < ip.length; i++) {
      const char = ip.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash;
    }
    return `ip_${Math.abs(hash).toString(16)}`;
  }
}

// Create a default logger for initialization
export function createLogger(config: WorkerConfig): Logger {
  return new Logger(config);
}
