# MoltWorker API Documentation

## Overview

MoltWorker provides a comprehensive REST API for interacting with the AI agent platform. All API endpoints follow RESTful conventions and return JSON responses.

## Base URL

```
http://localhost:8080/api/v1
```

## Authentication

All API endpoints (except registration and login) require authentication via JWT bearer token.

### Headers

```
Authorization: Bearer <access_token>
```

### Alternative: API Key

```
X-API-Key: <api_key>
```

## Endpoints

### Authentication

#### Register User
```http
POST /auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "username": "username",
  "password": "SecurePassword123",
  "full_name": "John Doe"
}
```

#### Login
```http
POST /auth/login
Content-Type: application/x-www-form-urlencoded

username=user@example.com&password=SecurePassword123
```

**Response:**
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "bearer",
  "expires_in": 1800
}
```

#### Refresh Token
```http
POST /auth/refresh
Content-Type: application/json

{
  "refresh_token": "eyJ..."
}
```

#### Logout
```http
POST /auth/logout
Authorization: Bearer <token>
Content-Type: application/json

{
  "refresh_token": "eyJ..."
}
```

### Users

#### Get Current User
```http
GET /users/me
Authorization: Bearer <token>
```

#### Update Current User
```http
PUT /users/me
Authorization: Bearer <token>
Content-Type: application/json

{
  "full_name": "Updated Name",
  "email": "newemail@example.com"
}
```

#### Change Password
```http
POST /users/me/password
Authorization: Bearer <token>
Content-Type: application/json

{
  "current_password": "OldPassword123",
  "new_password": "NewPassword456"
}
```

### Sessions

#### Create Session
```http
POST /sessions
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "My Chat Session",
  "description": "Optional description"
}
```

#### List Sessions
```http
GET /sessions?skip=0&limit=50
Authorization: Bearer <token>
```

#### Get Session
```http
GET /sessions/{session_id}
Authorization: Bearer <token>
```

#### Chat
```http
POST /sessions/{session_id}/chat
Authorization: Bearer <token>
Content-Type: application/json

{
  "message": "Hello, can you help me with..."
}
```

**Response:**
```json
{
  "message": {
    "id": "uuid",
    "session_id": "uuid",
    "role": "assistant",
    "content": "Of course! I'd be happy to help...",
    "content_type": "text",
    "created_at": "2024-01-15T10:30:00Z"
  },
  "session_id": "uuid",
  "tool_calls": [],
  "thoughts": []
}
```

#### Get Session Messages
```http
GET /sessions/{session_id}/messages?skip=0&limit=100
Authorization: Bearer <token>
```

#### End Session
```http
POST /sessions/{session_id}/end
Authorization: Bearer <token>
```

### Tools

#### List Tools
```http
GET /tools?category=coding&enabled_only=true
Authorization: Bearer <token>
```

#### Get Tool
```http
GET /tools/{tool_id}
Authorization: Bearer <token>
```

#### Get Tool by Name
```http
GET /tools/name/{tool_name}
Authorization: Bearer <token>
```

#### Create Tool (Admin)
```http
POST /tools
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "code_executor",
  "display_name": "Code Executor",
  "description": "Executes code in a sandboxed environment",
  "category": "coding",
  "schema": {
    "type": "object",
    "properties": {
      "language": {"type": "string"},
      "code": {"type": "string"}
    },
    "required": ["language", "code"]
  },
  "implementation_type": "docker",
  "implementation_config": {
    "image": "python:3.11",
    "command": ["python", "-c"]
  }
}
```

### Executions

#### Submit Execution
```http
POST /executions/submit
Authorization: Bearer <token>
Content-Type: application/json

{
  "tool_name": "code_executor",
  "parameters": {
    "language": "python",
    "code": "print('Hello, World!')"
  },
  "async_execution": true
}
```

#### List Executions
```http
GET /executions?task_id={task_id}&status=completed
Authorization: Bearer <token>
```

#### Get Execution
```http
GET /executions/{execution_id}
Authorization: Bearer <token>
```

#### Cancel Execution
```http
POST /executions/{execution_id}/cancel
Authorization: Bearer <token>
```

### Tasks

#### Create Task
```http
POST /tasks
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Analyze Data",
  "description": "Analyze the provided dataset",
  "session_id": "uuid"
}
```

#### List Tasks
```http
GET /tasks?session_id={id}&status=pending
Authorization: Bearer <token>
```

#### Update Task
```http
PUT /tasks/{task_id}
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "running",
  "progress": 0.5
}
```

#### Decompose Task
```http
POST /tasks/{task_id}/decompose
Authorization: Bearer <token>
```

## WebSocket API

### Chat WebSocket
```
ws://localhost:8080/ws/chat/{session_id}?token={access_token}
```

#### Send Message
```json
{
  "type": "message",
  "content": "Your message here"
}
```

#### Receive Messages
```json
// Typing indicator
{"type": "typing", "status": "start"}

// Streaming chunk
{"type": "chunk", "content": "partial response..."}

// Complete message
{
  "type": "message_complete",
  "role": "assistant",
  "content": "Full response here",
  "message_id": "uuid",
  "created_at": "2024-01-15T10:30:00Z"
}

// Typing end
{"type": "typing", "status": "end"}
```

## Error Responses

All errors follow this format:

```json
{
  "detail": "Error message description"
}
```

### Common Status Codes

| Code | Description |
|------|-------------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 422 | Validation Error |
| 500 | Internal Server Error |
| 503 | Service Unavailable |

## Rate Limiting

- Default: 100 requests per minute
- Authentication endpoints: 10 requests per minute
- Chat endpoints: 20 requests per minute

## Pagination

List endpoints support pagination:

```
?skip=0&limit=50
```

- `skip`: Number of items to skip (default: 0)
- `limit`: Maximum items to return (default: 50, max: 100-500 depending on endpoint)
