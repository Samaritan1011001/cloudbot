#!/bin/bash

# ClawdBot Load Testing Script
# Tests rate limiting and performance under load

set -e

# Configuration
BASE_URL=${1:-"http://localhost:8787"}
CONCURRENT_USERS=${2:-10}
REQUESTS_PER_USER=${3:-20}
MESSAGE="Hello, this is a load test message"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_info() {
  echo -e "${GREEN}[INFO]${NC} $1"
}

print_warn() {
  echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
  echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
  echo -e "${BLUE}========================================${NC}"
  echo -e "${BLUE}$1${NC}"
  echo -e "${BLUE}========================================${NC}"
}

# Check if curl is available
if ! command -v curl &> /dev/null; then
  print_error "curl is required but not installed."
  exit 1
fi

print_header "ClawdBot Load Test"
echo "Base URL: $BASE_URL"
echo "Concurrent Users: $CONCURRENT_USERS"
echo "Requests per User: $REQUESTS_PER_USER"
echo ""

# Test 1: Health Check
print_header "Test 1: Health Check"
print_info "Testing health endpoint..."

health_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/health")
health_body=$(echo "$health_response" | head -n -1)
health_status=$(echo "$health_response" | tail -n 1)

if [[ "$health_status" == "200" ]]; then
  print_info "Health check passed ✓"
  echo "$health_body" | head -c 200
  echo ""
else
  print_error "Health check failed with status $health_status"
  exit 1
fi

# Test 2: Single Chat Request
print_header "Test 2: Single Chat Request"
print_info "Testing single chat request..."

# Create a session first
session_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/session/new" \
  -H "Content-Type: application/json")
session_body=$(echo "$session_response" | head -n -1)
session_status=$(echo "$session_response" | tail -n 1)

if [[ "$session_status" == "201" ]]; then
  SESSION_ID=$(echo "$session_body" | grep -o '"sessionId":"[^"]*"' | cut -d'"' -f4)
  print_info "Session created: $SESSION_ID"
else
  print_warn "Session creation returned status $session_status, proceeding without session"
  SESSION_ID=""
fi

# Test 3: Rate Limiting
print_header "Test 3: Rate Limit Testing"
print_info "Testing rate limiting with rapid requests..."

rate_limit_hit=false
rate_limit_count=0
success_count=0

for i in $(seq 1 15); do
  response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/chat" \
    -H "Content-Type: application/json" \
    -d "{\"message\": \"Rate limit test $i\", \"sessionId\": \"$SESSION_ID\"}")
  
  status=$(echo "$response" | tail -n 1)
  
  if [[ "$status" == "429" ]]; then
    rate_limit_hit=true
    ((rate_limit_count++))
  elif [[ "$status" == "200" ]]; then
    ((success_count++))
  fi
  
  echo -n "."
done
echo ""

print_info "Successful requests: $success_count"
print_info "Rate limited requests: $rate_limit_count"

if [[ "$rate_limit_hit" == "true" ]]; then
  print_info "Rate limiting is working ✓"
else
  print_warn "Rate limiting may not be triggered (depends on configuration)"
fi

# Test 4: Concurrent Load Test
print_header "Test 4: Concurrent Load Test"
print_info "Running concurrent requests..."

# Create temp file for results
RESULTS_FILE=$(mktemp)

# Function to run requests for a single user
run_user_requests() {
  local user_id=$1
  local success=0
  local failed=0
  local rate_limited=0
  local total_time=0
  
  for i in $(seq 1 $REQUESTS_PER_USER); do
    start_time=$(date +%s%N)
    
    response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/chat" \
      -H "Content-Type: application/json" \
      -H "X-User-Id: user-$user_id" \
      -d "{\"message\": \"Load test message $i from user $user_id\"}" \
      --max-time 30 2>/dev/null || echo -e "\n000")
    
    end_time=$(date +%s%N)
    duration=$(( (end_time - start_time) / 1000000 ))
    total_time=$((total_time + duration))
    
    status=$(echo "$response" | tail -n 1)
    
    case "$status" in
      200) ((success++)) ;;
      429) ((rate_limited++)) ;;
      *) ((failed++)) ;;
    esac
  done
  
  avg_time=$((total_time / REQUESTS_PER_USER))
  echo "user-$user_id,$success,$failed,$rate_limited,$avg_time" >> "$RESULTS_FILE"
}

# Run concurrent users
for user in $(seq 1 $CONCURRENT_USERS); do
  run_user_requests $user &
done

# Wait for all background jobs
wait

# Aggregate results
total_success=0
total_failed=0
total_rate_limited=0
total_avg_time=0

while IFS=, read -r user success failed rate_limited avg_time; do
  total_success=$((total_success + success))
  total_failed=$((total_failed + failed))
  total_rate_limited=$((total_rate_limited + rate_limited))
  total_avg_time=$((total_avg_time + avg_time))
done < "$RESULTS_FILE"

total_requests=$((CONCURRENT_USERS * REQUESTS_PER_USER))
avg_response_time=$((total_avg_time / CONCURRENT_USERS))

# Clean up
rm -f "$RESULTS_FILE"

# Print results
print_header "Load Test Results"
echo ""
echo "Total Requests: $total_requests"
echo "Successful:     $total_success"
echo "Failed:         $total_failed"
echo "Rate Limited:   $total_rate_limited"
echo "Avg Response:   ${avg_response_time}ms"
echo ""

success_rate=$(echo "scale=2; $total_success * 100 / $total_requests" | bc)
print_info "Success Rate: ${success_rate}%"

if (( $(echo "$success_rate > 50" | bc -l) )); then
  print_info "Load test passed ✓"
else
  print_warn "Low success rate - check configuration and rate limits"
fi

# Test 5: Session Cleanup
print_header "Test 5: Session Cleanup"
if [[ -n "$SESSION_ID" ]]; then
  print_info "Deleting test session..."
  
  delete_response=$(curl -s -w "\n%{http_code}" -X DELETE "$BASE_URL/session/$SESSION_ID")
  delete_status=$(echo "$delete_response" | tail -n 1)
  
  if [[ "$delete_status" == "200" ]]; then
    print_info "Session deleted successfully ✓"
  else
    print_warn "Session deletion returned status $delete_status"
  fi
fi

print_header "Load Test Complete"
echo ""
echo "Summary:"
echo "  - Health Check: Passed"
echo "  - Rate Limiting: $([ "$rate_limit_hit" == "true" ] && echo "Working" || echo "Not triggered")"
echo "  - Load Test: ${success_rate}% success rate"
echo ""
