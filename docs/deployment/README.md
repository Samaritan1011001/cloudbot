# MoltWorker Deployment Guide

## Prerequisites

- Docker and Docker Compose v2.0+
- Kubernetes 1.24+ (for K8s deployment)
- Helm 3.0+ (for Helm deployment)
- Minimum 4GB RAM, 2 CPU cores
- PostgreSQL 15+ (if using external DB)
- Redis 7+ (if using external Redis)

## Quick Start with Docker Compose

### 1. Clone the Repository

```bash
git clone https://github.com/your-org/moltworker.git
cd moltworker
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and set the following required values:

```env
# Database
POSTGRES_PASSWORD=your-secure-password

# Redis
REDIS_PASSWORD=your-redis-password

# JWT (minimum 32 characters)
JWT_SECRET=your-super-secret-jwt-key-min-32-chars

# Encryption (32 bytes for AES-256)
ENCRYPTION_KEY=your-32-byte-encryption-key

# LLM API Keys (at least one required)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
```

### 3. Start Services

```bash
docker-compose up -d
```

### 4. Initialize Database

The database schema is automatically created on first run.

### 5. Access the Application

- Web Interface: http://localhost:3000
- API Gateway: http://localhost:8080
- Grafana: http://localhost:3001 (admin/admin)
- Prometheus: http://localhost:9090

## Production Deployment

### Environment Configuration

For production, ensure:

1. **Strong passwords**: Use generated passwords (min 32 chars)
2. **HTTPS**: Configure TLS certificates
3. **External databases**: Use managed PostgreSQL and Redis
4. **Secrets management**: Use vault or K8s secrets

### Docker Compose (Production)

```bash
# Use production compose file
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

### Kubernetes Deployment

#### Using kubectl

```bash
# Create namespace
kubectl create namespace moltworker

# Apply secrets first
kubectl apply -f k8s/base/secrets.yaml

# Deploy all resources
kubectl apply -f k8s/base/deployment.yaml
```

#### Using Helm

```bash
# Add dependencies
helm dependency update k8s/helm/moltworker

# Install
helm install moltworker k8s/helm/moltworker \
  --namespace moltworker \
  --create-namespace \
  --set secrets.jwtSecret="your-jwt-secret" \
  --set secrets.encryptionKey="your-encryption-key" \
  --set secrets.openaiApiKey="your-openai-key"
```

#### Upgrading

```bash
helm upgrade moltworker k8s/helm/moltworker \
  --namespace moltworker \
  --reuse-values
```

## Scaling

### Horizontal Pod Autoscaling

```yaml
# Enable in values.yaml
autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 80
```

### Manual Scaling

```bash
# Docker Compose
docker-compose up -d --scale agent-engine=3

# Kubernetes
kubectl scale deployment agent-engine --replicas=3 -n moltworker
```

## Monitoring

### Prometheus Metrics

All services expose metrics at `/metrics`:

- Request rate
- Response latency
- Error rate
- Memory usage
- Active connections

### Grafana Dashboards

Pre-configured dashboards available:

1. **Overview**: System-wide metrics
2. **Service Details**: Per-service breakdown
3. **Execution Stats**: Tool execution metrics

### Alerting

AlertManager is configured with:

- Service down alerts
- High CPU/memory usage
- High error rates
- Slow response times

## Backup and Recovery

### Database Backup

```bash
# Create backup
docker exec moltworker-postgres pg_dump -U moltworker moltworker > backup.sql

# Restore backup
docker exec -i moltworker-postgres psql -U moltworker moltworker < backup.sql
```

### Redis Backup

```bash
# Trigger RDB snapshot
docker exec moltworker-redis redis-cli -a $REDIS_PASSWORD BGSAVE

# Copy dump file
docker cp moltworker-redis:/data/dump.rdb ./redis-backup.rdb
```

## Security Checklist

- [ ] Change all default passwords
- [ ] Enable TLS/HTTPS
- [ ] Configure network policies (K8s)
- [ ] Enable audit logging
- [ ] Set up backup schedule
- [ ] Configure rate limiting
- [ ] Review RBAC permissions
- [ ] Enable security scanning in CI/CD

## Troubleshooting

### Common Issues

#### Services not starting

```bash
# Check logs
docker-compose logs -f auth-service
docker-compose logs -f agent-engine
```

#### Database connection errors

```bash
# Check PostgreSQL status
docker exec moltworker-postgres pg_isready
```

#### Redis connection errors

```bash
# Check Redis status
docker exec moltworker-redis redis-cli -a $REDIS_PASSWORD ping
```

### Health Checks

```bash
# Check all service health
curl http://localhost:8001/health/ready  # Auth
curl http://localhost:8002/health/ready  # Agent
curl http://localhost:8003/health/ready  # Tools
curl http://localhost:8004/health/ready  # Executor
```
