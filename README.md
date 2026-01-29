# MoltWorker

Self-hosted AI Agent Platform for executing complex tasks with tool integration and secure sandboxed execution.

## Features

- 🤖 **AI Agent Engine**: LLM-powered conversational AI with task decomposition and planning
- 🔧 **Tool Registry**: Extensible tool system with validation and credential management
- 🔒 **Secure Execution**: Docker-based sandboxed execution with resource limits
- 🔐 **Authentication**: JWT-based auth with RBAC and API key support
- 💬 **Real-time Chat**: WebSocket-enabled chat with streaming responses
- 📊 **Monitoring**: Prometheus metrics with Grafana dashboards
- 🚀 **Scalable**: Kubernetes-ready with horizontal scaling support

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        API Gateway (Nginx)                       │
└───────────────────────────┬─────────────────────────────────────┘
                            │
    ┌───────────────────────┼───────────────────────┐
    │                       │                       │
    ▼                       ▼                       ▼
┌─────────┐           ┌─────────┐           ┌─────────────┐
│  Auth   │           │  Agent  │           │    Tool     │
│ Service │           │ Engine  │           │  Registry   │
└────┬────┘           └────┬────┘           └──────┬──────┘
     │                     │                       │
     │                     ▼                       │
     │              ┌─────────────┐                │
     │              │  Execution  │◄───────────────┘
     │              │   Manager   │
     │              └──────┬──────┘
     │                     │
     │                     ▼
     │              ┌─────────────┐
     │              │   Docker    │
     │              │  Sandboxes  │
     │              └─────────────┘
     │
     ▼
┌─────────────────────────────────────────────────────────────────┐
│                    PostgreSQL / Redis                            │
└─────────────────────────────────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Docker and Docker Compose v2.0+
- At least 4GB RAM and 2 CPU cores

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/your-org/moltworker.git
   cd moltworker
   ```

2. Configure environment:
   ```bash
   cp .env.example .env
   # Edit .env with your settings (especially API keys)
   ```

3. Start all services:
   ```bash
   docker-compose up -d
   ```

4. Access the application:
   - Web Interface: http://localhost:3000
   - API: http://localhost:8080
   - Grafana: http://localhost:3001

## Project Structure

```
moltworker/
├── agent-engine/          # Core AI agent service
├── auth-service/          # Authentication & authorization
├── execution-manager/     # Sandboxed execution
├── tool-registry/         # Tool management
├── web-interface/         # React frontend
├── monitoring/            # Prometheus, Grafana, AlertManager
├── db/                    # Database migrations
├── docker/                # Docker configurations
├── k8s/                   # Kubernetes manifests
├── docs/                  # Documentation
└── tests/                 # Integration tests
```

## Services

| Service | Port | Description |
|---------|------|-------------|
| Auth Service | 8001 | Authentication, users, roles |
| Agent Engine | 8002 | LLM integration, sessions, tasks |
| Tool Registry | 8003 | Tool management, credentials |
| Execution Manager | 8004 | Sandboxed tool execution |
| Web Interface | 3000 | React frontend |
| API Gateway | 8080 | Nginx reverse proxy |
| PostgreSQL | 5432 | Primary database |
| Redis | 6379 | Cache and message broker |
| Prometheus | 9090 | Metrics collection |
| Grafana | 3001 | Metrics visualization |
| AlertManager | 9093 | Alert management |

## Configuration

Key environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `POSTGRES_PASSWORD` | PostgreSQL password | Required |
| `REDIS_PASSWORD` | Redis password | Required |
| `JWT_SECRET` | JWT signing key (32+ chars) | Required |
| `ENCRYPTION_KEY` | AES-256 encryption key | Required |
| `OPENAI_API_KEY` | OpenAI API key | Optional |
| `ANTHROPIC_API_KEY` | Anthropic API key | Optional |
| `LLM_PROVIDER` | LLM provider (openai/anthropic) | openai |
| `LLM_MODEL` | LLM model name | gpt-4 |

## API Documentation

See [docs/api/README.md](docs/api/README.md) for complete API documentation.

### Quick Example

```bash
# Register user
curl -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","username":"user","password":"Password123"}'

# Login
curl -X POST http://localhost:8080/api/v1/auth/login \
  -d "username=user&password=Password123"

# Create session
curl -X POST http://localhost:8080/api/v1/sessions \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"My Session"}'

# Chat
curl -X POST http://localhost:8080/api/v1/sessions/<session_id>/chat \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"message":"Hello, help me write Python code"}'
```

## Deployment

### Docker Compose

```bash
docker-compose up -d
```

### Kubernetes

```bash
kubectl apply -f k8s/base/deployment.yaml
```

### Helm

```bash
helm install moltworker k8s/helm/moltworker --namespace moltworker
```

See [docs/deployment/README.md](docs/deployment/README.md) for detailed deployment instructions.

## Development

### Running Tests

```bash
# Backend tests
cd auth-service && pytest tests/
cd agent-engine && pytest tests/
cd tool-registry && pytest tests/
cd execution-manager && pytest tests/

# Frontend tests
cd web-interface && npm test
```

### Code Quality

```bash
# Linting
flake8 auth-service agent-engine tool-registry execution-manager
black --check auth-service agent-engine tool-registry execution-manager

# Type checking
mypy auth-service agent-engine tool-registry execution-manager
```

## Security

- JWT-based authentication with refresh tokens
- RBAC (Role-Based Access Control)
- AES-256 encryption for sensitive data
- Sandboxed Docker execution with resource limits
- Input validation and sanitization
- Audit logging for all operations

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

[Add your license here]

## Support

- Documentation: [docs/](docs/)
- Issues: [GitHub Issues](https://github.com/your-org/moltworker/issues)
