# ClawdBot - AI Chat Application on Cloudflare Workers

ClawdBot is a serverless AI-powered chat application built on Cloudflare Workers. It provides a scalable, low-latency chat interface with support for multiple AI providers (Anthropic Claude and OpenAI).

## Features

- **Multi-Provider AI Support**: Seamlessly switch between Anthropic Claude and OpenAI GPT models
- **Session Management**: Persistent conversation history stored in Cloudflare KV
- **Rate Limiting**: Per-user and per-IP rate limiting to prevent abuse
- **Security**: Encrypted session storage, input sanitization, and secure API key handling
- **Performance**: Optimized for edge deployment with response caching and compression
- **Monitoring**: Structured logging and metrics collection for observability

## API Endpoints

### Chat

**POST /chat**

Send a chat message and receive an AI-generated response.

```bash
curl -X POST https://your-worker.workers.dev/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Hello, how can you help me?",
    "sessionId": "optional-session-uuid",
    "provider": "anthropic"
  }'
```

**Request Body:**
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| message | string | Yes | User message (max 4000 chars) |
| sessionId | string | No | Existing session UUID |
| provider | string | No | AI provider: "anthropic" or "openai" |

**Response:**
```json
{
  "success": true,
  "sessionId": "123e4567-e89b-12d3-a456-426614174000",
  "response": "Hello! I'm here to help...",
  "timestamp": 1706544000000,
  "metadata": {
    "provider": "anthropic",
    "model": "claude-3-sonnet-20240229",
    "tokensUsed": 150,
    "responseTimeMs": 250
  }
}
```

### Health Check

**GET /health**

Check system health and service availability.

```bash
curl https://your-worker.workers.dev/health
```

**Response:**
```json
{
  "status": "healthy",
  "timestamp": 1706544000000,
  "version": "1.0.0",
  "environment": "production",
  "checks": {
    "kv": true,
    "anthropic": true,
    "openai": true
  }
}
```

Status values:
- `healthy`: All systems operational
- `degraded`: Some non-critical services unavailable
- `unhealthy`: Critical services unavailable (returns HTTP 503)

### Session Management

**POST /session/new**

Create a new conversation session.

```bash
curl -X POST https://your-worker.workers.dev/session/new
```

**Response:**
```json
{
  "success": true,
  "sessionId": "123e4567-e89b-12d3-a456-426614174000",
  "createdAt": 1706544000000,
  "expiresAt": 1706547600000
}
```

**GET /session/{id}**

Get session information.

```bash
curl https://your-worker.workers.dev/session/123e4567-e89b-12d3-a456-426614174000
```

**DELETE /session/{id}**

Delete a session and its conversation history.

```bash
curl -X DELETE https://your-worker.workers.dev/session/123e4567-e89b-12d3-a456-426614174000
```

## Error Responses

All error responses follow this structure:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}
  },
  "timestamp": 1706544000000,
  "requestId": "abc123def456"
}
```

### Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| INVALID_REQUEST | 400 | Malformed request |
| INVALID_MESSAGE | 400 | Message validation failed |
| INVALID_SESSION_ID | 400 | Invalid session UUID format |
| SESSION_NOT_FOUND | 404 | Session doesn't exist or expired |
| ENDPOINT_NOT_FOUND | 404 | Unknown endpoint |
| METHOD_NOT_ALLOWED | 405 | HTTP method not allowed |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| INTERNAL_ERROR | 500 | Server error |
| AI_PROVIDER_ERROR | 502 | AI provider error |

## Rate Limiting

ClawdBot implements two levels of rate limiting:

1. **Per-User Limit**: 10 messages per minute
2. **Per-IP Limit**: 50 requests per hour

Rate limit headers are included in all responses:

```
X-RateLimit-User-Limit: 10
X-RateLimit-User-Remaining: 7
X-RateLimit-User-Reset: 1706544060000
X-RateLimit-IP-Limit: 50
X-RateLimit-IP-Remaining: 45
X-RateLimit-IP-Reset: 1706547600000
```

When rate limited, the response includes a `Retry-After` header indicating seconds until the limit resets.

## Deployment

### Prerequisites

- Node.js 18+
- Cloudflare account
- Wrangler CLI (`npm install -g wrangler`)

### Setup

1. **Clone and install dependencies:**
   ```bash
   git clone <repository>
   cd cloudbot
   npm install
   ```

2. **Configure Cloudflare:**
   ```bash
   wrangler login
   ```

3. **Create KV namespaces:**
   ```bash
   # Development/Preview
   wrangler kv:namespace create "SESSIONS"
   wrangler kv:namespace create "SESSIONS" --preview
   
   # Staging
   wrangler kv:namespace create "SESSIONS" --env staging
   
   # Production
   wrangler kv:namespace create "SESSIONS" --env production
   ```

4. **Update wrangler.toml with KV namespace IDs**

5. **Set secrets:**
   ```bash
   # Required
   wrangler secret put ANTHROPIC_API_KEY
   wrangler secret put ENCRYPTION_KEY
   
   # Optional
   wrangler secret put OPENAI_API_KEY
   ```

   Generate encryption key:
   ```bash
   openssl rand -hex 32
   ```

### Deploy

```bash
# Staging
npm run deploy:staging

# Production
npm run deploy:production

# Or use the deploy script
./scripts/deploy.sh production
```

### Local Development

```bash
npm run dev
```

This starts a local development server at `http://localhost:8787`.

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| ENVIRONMENT | development | Environment name |
| LOG_LEVEL | info | Logging level |
| DEFAULT_AI_PROVIDER | anthropic | Default AI provider |
| MAX_CONVERSATION_HISTORY | 20 | Max messages in history |
| MAX_MESSAGE_LENGTH | 4000 | Max message characters |
| RATE_LIMIT_MESSAGES_PER_MINUTE | 10 | Per-user rate limit |
| RATE_LIMIT_REQUESTS_PER_HOUR | 50 | Per-IP rate limit |
| SESSION_TTL_SECONDS | 3600 | Session expiration (1 hour) |

### Secrets

| Secret | Required | Description |
|--------|----------|-------------|
| ANTHROPIC_API_KEY | Yes* | Anthropic API key |
| OPENAI_API_KEY | No | OpenAI API key |
| ENCRYPTION_KEY | Yes | 32-byte hex key for encryption |

*Required if using Anthropic as default provider

## Monitoring

### Logging

All operations produce structured JSON logs:

```json
{
  "level": "info",
  "timestamp": 1706544000000,
  "requestId": "abc123",
  "message": "Request completed",
  "data": {
    "path": "/chat",
    "method": "POST",
    "status": 200,
    "durationMs": 250
  },
  "env": "production"
}
```

View logs:
```bash
wrangler tail --env production
```

### Metrics

Metrics are aggregated and logged periodically:

- Request count
- Error count and rate
- Average response time
- Rate limit hits
- AI provider requests and errors

### Cloudflare Analytics

View request analytics in the Cloudflare dashboard under Workers > Analytics.

## Testing

```bash
# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests
npm run test:integration

# Run E2E tests
npm run test:e2e

# Run with coverage
npm run test:coverage
```

### Load Testing

```bash
./scripts/load-test.sh http://localhost:8787 10 20
```

Arguments:
1. Base URL
2. Number of concurrent users
3. Requests per user

## Troubleshooting

### Common Issues

**1. "ANTHROPIC_API_KEY is not configured"**
- Ensure the secret is set: `wrangler secret put ANTHROPIC_API_KEY`
- Verify the environment: `wrangler secret list --env <environment>`

**2. Rate limit immediately triggered**
- Check current limits in wrangler.toml
- Clear rate limit state (sessions expire automatically)

**3. Session not found**
- Sessions expire after SESSION_TTL_SECONDS (default: 1 hour)
- Create a new session if expired

**4. "KV namespace not found"**
- Ensure KV namespace is created and ID matches wrangler.toml
- Check the correct environment is being used

### Debug Mode

Set `LOG_LEVEL=debug` to enable verbose logging:

```toml
# wrangler.toml
[vars]
LOG_LEVEL = "debug"
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Cloudflare Edge                          │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                 ClawdBot Worker                      │   │
│  │  ┌─────────┐  ┌──────────────┐  ┌──────────────┐   │   │
│  │  │ Router  │──│  Middleware  │──│   Handlers   │   │   │
│  │  └─────────┘  │  - Validate  │  │  - /chat     │   │   │
│  │               │  - RateLimit │  │  - /health   │   │   │
│  │               │  - Error     │  │  - /session  │   │   │
│  │               └──────────────┘  └──────────────┘   │   │
│  │                      │                              │   │
│  │  ┌──────────────────────────────────────────────┐  │   │
│  │  │              Service Layer                    │  │   │
│  │  │  ┌────────────────┐  ┌────────────────────┐  │  │   │
│  │  │  │ SessionManager │  │   AI Providers     │  │  │   │
│  │  │  │    + KV Store  │  │ - Anthropic Claude │  │  │   │
│  │  │  └────────────────┘  │ - OpenAI GPT       │  │  │   │
│  │  │                      └────────────────────┘  │  │   │
│  │  └──────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────┘   │
│                          │                                  │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                 Cloudflare KV                        │   │
│  │           (Sessions, Rate Limits)                    │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
         ┌──────────────────────────────────┐
         │        External AI APIs           │
         │  ┌────────────┐  ┌────────────┐  │
         │  │ Anthropic  │  │   OpenAI   │  │
         │  │    API     │  │    API     │  │
         │  └────────────┘  └────────────┘  │
         └──────────────────────────────────┘
```

## Runbook

### Common Operational Tasks

#### Rotate Encryption Key

1. Generate new key: `openssl rand -hex 32`
2. Update secret: `wrangler secret put ENCRYPTION_KEY --env production`
3. Note: Existing sessions will be invalidated

#### Clear Rate Limits

Rate limit data is stored in KV with automatic TTL. To force clear:
1. Sessions namespace stores rate limit state with prefix `ratelimit:`
2. These automatically expire based on the rate limit window

#### Scale for High Traffic

1. Cloudflare Workers auto-scale, but consider:
   - Increasing rate limits if needed
   - Optimizing AI provider selection
   - Adding caching for common responses

#### Rotate AI API Keys

1. Update secret: `wrangler secret put ANTHROPIC_API_KEY --env production`
2. Changes take effect on next request
3. No downtime required

### Emergency Procedures

#### Disable AI Provider

Set empty API key to disable a provider:
```bash
wrangler secret delete ANTHROPIC_API_KEY --env production
```

#### Enable Maintenance Mode

Return 503 for all requests by setting:
```bash
wrangler secret put MAINTENANCE_MODE --env production
# Enter: true
```

(Requires code modification to check this secret)

## License

MIT
