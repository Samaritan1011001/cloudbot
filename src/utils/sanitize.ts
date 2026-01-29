/**
 * Input Sanitization
 * Sanitizes user input to prevent injection attacks and ensure data quality
 */

// Maximum lengths for different input types
const MAX_LENGTHS = {
  message: 4000,
  sessionId: 36, // UUID length
  provider: 20,
};

// Characters to strip from user messages
const CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

// Potentially dangerous patterns
const INJECTION_PATTERNS = [
  /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
  /javascript:/gi,
  /on\w+\s*=/gi,
];

export interface SanitizeOptions {
  maxLength?: number;
  stripHtml?: boolean;
  stripControlChars?: boolean;
  trim?: boolean;
}

/**
 * Sanitize a user message
 */
export function sanitizeMessage(
  message: string,
  options: SanitizeOptions = {}
): string {
  const {
    maxLength = MAX_LENGTHS.message,
    stripHtml = true,
    stripControlChars = true,
    trim = true,
  } = options;

  let sanitized = message;

  // Remove control characters
  if (stripControlChars) {
    sanitized = sanitized.replace(CONTROL_CHARS_REGEX, '');
  }

  // Strip potential HTML/script injection
  if (stripHtml) {
    for (const pattern of INJECTION_PATTERNS) {
      sanitized = sanitized.replace(pattern, '');
    }
  }

  // Trim whitespace
  if (trim) {
    sanitized = sanitized.trim();
  }

  // Enforce length limit
  if (sanitized.length > maxLength) {
    sanitized = sanitized.substring(0, maxLength);
  }

  return sanitized;
}

/**
 * Validate and sanitize session ID (UUID format)
 */
export function sanitizeSessionId(sessionId: string): string | null {
  if (!sessionId || typeof sessionId !== 'string') {
    return null;
  }

  // Trim and lowercase
  const sanitized = sessionId.trim().toLowerCase();

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (!uuidRegex.test(sanitized)) {
    return null;
  }

  return sanitized;
}

/**
 * Validate and sanitize AI provider name
 */
export function sanitizeProvider(provider: string): 'anthropic' | 'openai' | null {
  if (!provider || typeof provider !== 'string') {
    return null;
  }

  const sanitized = provider.trim().toLowerCase();
  
  if (sanitized === 'anthropic' || sanitized === 'openai') {
    return sanitized;
  }

  return null;
}

/**
 * Sanitize object for logging (remove sensitive fields)
 */
export function sanitizeForLogging<T extends Record<string, unknown>>(
  obj: T,
  sensitiveFields: string[] = ['apiKey', 'authorization', 'token', 'password', 'secret']
): T {
  const sanitized = { ...obj };

  for (const field of sensitiveFields) {
    if (field in sanitized) {
      (sanitized as Record<string, unknown>)[field] = '[REDACTED]';
    }
  }

  // Deep sanitize nested objects
  for (const [key, value] of Object.entries(sanitized)) {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      (sanitized as Record<string, unknown>)[key] = sanitizeForLogging(
        value as Record<string, unknown>,
        sensitiveFields
      );
    }
  }

  return sanitized;
}

/**
 * Escape special characters for safe storage/display
 */
export function escapeSpecialChars(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

/**
 * Validate message content
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: string;
}

export function validateMessage(
  message: unknown,
  maxLength: number = MAX_LENGTHS.message
): ValidationResult {
  const errors: string[] = [];

  // Check type
  if (typeof message !== 'string') {
    return {
      valid: false,
      errors: ['Message must be a string'],
    };
  }

  // Check empty
  if (!message.trim()) {
    return {
      valid: false,
      errors: ['Message cannot be empty'],
    };
  }

  // Check length
  if (message.length > maxLength) {
    errors.push(`Message exceeds maximum length of ${maxLength} characters`);
  }

  // Sanitize and return
  const sanitized = sanitizeMessage(message, { maxLength });

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}
