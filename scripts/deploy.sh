#!/bin/bash

# ClawdBot Deployment Script
# Supports staging and production environments

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Print with color
print_info() {
  echo -e "${GREEN}[INFO]${NC} $1"
}

print_warn() {
  echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
  echo -e "${RED}[ERROR]${NC} $1"
}

# Default to staging environment
ENVIRONMENT=${1:-staging}

# Validate environment
if [[ "$ENVIRONMENT" != "staging" && "$ENVIRONMENT" != "production" ]]; then
  print_error "Invalid environment: $ENVIRONMENT"
  echo "Usage: $0 [staging|production]"
  exit 1
fi

print_info "Deploying ClawdBot to $ENVIRONMENT environment..."

# Check if wrangler is installed
if ! command -v wrangler &> /dev/null; then
  print_error "Wrangler CLI not found. Please install it first:"
  echo "npm install -g wrangler"
  exit 1
fi

# Check if logged in to Cloudflare
print_info "Checking Cloudflare authentication..."
if ! wrangler whoami &> /dev/null; then
  print_error "Not authenticated with Cloudflare."
  echo "Please run: wrangler login"
  exit 1
fi

# Run type checking
print_info "Running type checks..."
npm run typecheck

# Run tests
print_info "Running tests..."
npm run test

# Check for required secrets
print_info "Verifying required secrets are set..."

check_secret() {
  local secret_name=$1
  local env_flag=""
  
  if [[ "$ENVIRONMENT" != "development" ]]; then
    env_flag="--env $ENVIRONMENT"
  fi
  
  # Note: This is a simple check - wrangler doesn't have a direct way to verify secrets
  print_warn "Please ensure $secret_name is set using: wrangler secret put $secret_name $env_flag"
}

check_secret "ANTHROPIC_API_KEY"
check_secret "ENCRYPTION_KEY"

# Optional secrets
print_info "Optional: OPENAI_API_KEY (for fallback provider)"

# Deploy
print_info "Deploying to $ENVIRONMENT..."

if [[ "$ENVIRONMENT" == "production" ]]; then
  print_warn "⚠️  You are deploying to PRODUCTION!"
  read -p "Are you sure you want to continue? (y/N) " -n 1 -r
  echo
  if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_info "Deployment cancelled."
    exit 0
  fi
fi

wrangler deploy --env "$ENVIRONMENT"

print_info "Deployment complete! ✓"

# Print post-deployment info
echo ""
print_info "Post-deployment checklist:"
echo "  1. Verify health endpoint: curl https://clawdbot-$ENVIRONMENT.<your-subdomain>.workers.dev/health"
echo "  2. Test chat endpoint with a sample message"
echo "  3. Check Cloudflare dashboard for analytics"
echo "  4. Monitor logs: wrangler tail --env $ENVIRONMENT"
echo ""

# Show deployment URL
if [[ "$ENVIRONMENT" == "production" ]]; then
  print_info "Production URL: https://clawdbot-production.<your-subdomain>.workers.dev"
else
  print_info "Staging URL: https://clawdbot-staging.<your-subdomain>.workers.dev"
fi
