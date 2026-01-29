# MoltWorker User Guide

## Introduction

MoltWorker is a self-hosted AI agent platform that enables you to interact with AI assistants, manage tools, and execute tasks in a secure environment.

## Getting Started

### Creating an Account

1. Navigate to the MoltWorker web interface
2. Click "Sign Up" on the login page
3. Fill in your details:
   - Username (letters, numbers, underscores, hyphens)
   - Email address
   - Password (8+ characters, uppercase, lowercase, digit)
4. Click "Sign Up" to create your account

### Logging In

1. Enter your username or email
2. Enter your password
3. Click "Sign In"

## Chat Interface

### Starting a Conversation

1. Click the "+" button in the Conversations panel
2. A new conversation will be created automatically
3. Type your message in the input field
4. Press Enter or click the send button

### Conversation Features

- **Real-time streaming**: See responses as they're generated
- **Markdown support**: Responses can include formatted text, code blocks, and lists
- **History**: All conversations are saved and can be accessed later
- **Context awareness**: The AI remembers previous messages in the conversation

### Example Prompts

```
"Help me write a Python function to sort a list"
"Explain the concept of machine learning"
"What are the best practices for REST API design?"
"Help me debug this code: [paste your code]"
```

## Tools

### Browsing Tools

1. Navigate to the Tools page
2. Browse available tools by category
3. Use the search bar to find specific tools

### Tool Categories

- **Coding**: Code execution, syntax highlighting
- **Data**: Data processing and analysis
- **Web**: Web scraping, API calls
- **System**: File operations, system commands

### Using Tools

1. Select a tool from the list
2. Click "Execute"
3. Fill in the required parameters
4. Click "Run" to execute

## Tasks

### Creating Tasks

1. Navigate to the Tasks page
2. Click "New Task"
3. Enter task details:
   - Title
   - Description
   - Priority (optional)
4. Click "Create"

### Task Status

- **Pending**: Task is queued
- **Running**: Task is being executed
- **Completed**: Task finished successfully
- **Failed**: Task encountered an error
- **Cancelled**: Task was manually cancelled

### Task Decomposition

For complex tasks, MoltWorker can break them down:

1. Create a main task
2. Click "Decompose" on the task card
3. AI will create subtasks automatically

## Settings

### Profile Settings

- Update your display name
- Change your email address
- Manage your password

### Preferences

- **Notifications**: Enable/disable notifications
- **Dark Mode**: Toggle dark/light theme
- **Auto-save**: Automatically save conversations

### API Keys

For programmatic access:

1. Go to Settings > API Keys
2. Click "Generate New API Key"
3. Copy and store the key securely
4. Use the key in the `X-API-Key` header

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Enter | Send message |
| Shift+Enter | New line in message |
| Ctrl/Cmd+N | New conversation |
| Ctrl/Cmd+/ | Toggle sidebar |

## Tips for Better Results

### Clear Communication

- Be specific about what you need
- Provide context when relevant
- Break complex requests into smaller parts

### Using Context

- Reference previous messages: "Based on the code above..."
- Provide examples of desired output
- Specify format preferences

### Error Handling

- If you get an error, try rephrasing
- Check that tools have required permissions
- Review error messages for specific issues

## FAQ

### Why is the AI not responding?

- Check your internet connection
- Verify the session is still active
- Try refreshing the page

### How do I clear conversation history?

- Delete individual conversations from the sidebar
- Or create a new conversation to start fresh

### Can I export my conversations?

- Currently, conversations can be viewed in the interface
- API access allows programmatic retrieval

### Is my data secure?

- All data is stored on your own servers
- Communications are encrypted in transit
- Credentials are encrypted at rest

## Support

For issues or questions:

1. Check the FAQ above
2. Review the API documentation
3. Contact your system administrator
