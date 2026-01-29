"""Pydantic schemas for Agent Engine."""
from datetime import datetime
from typing import Optional, List, Dict, Any
from uuid import UUID
from pydantic import BaseModel, Field


class SessionBase(BaseModel):
    """Base session schema."""
    title: Optional[str] = None
    description: Optional[str] = None


class SessionCreate(SessionBase):
    """Schema for creating a session."""
    context: Optional[Dict[str, Any]] = {}
    metadata: Optional[Dict[str, Any]] = {}


class SessionUpdate(BaseModel):
    """Schema for updating a session."""
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    context: Optional[Dict[str, Any]] = None


class SessionResponse(SessionBase):
    """Schema for session response."""
    id: UUID
    user_id: UUID
    status: str
    context: Dict[str, Any]
    created_at: datetime
    updated_at: datetime
    ended_at: Optional[datetime] = None
    metadata: Optional[Dict[str, Any]] = None
    message_count: Optional[int] = 0

    class Config:
        from_attributes = True


class MessageBase(BaseModel):
    """Base message schema."""
    role: str
    content: str
    content_type: str = "text"


class MessageCreate(MessageBase):
    """Schema for creating a message."""
    metadata: Optional[Dict[str, Any]] = {}
    parent_message_id: Optional[UUID] = None
    tool_call_id: Optional[str] = None
    tool_name: Optional[str] = None


class MessageResponse(MessageBase):
    """Schema for message response."""
    id: UUID
    session_id: UUID
    created_at: datetime
    metadata: Optional[Dict[str, Any]] = None
    parent_message_id: Optional[UUID] = None
    tool_call_id: Optional[str] = None
    tool_name: Optional[str] = None

    class Config:
        from_attributes = True


class TaskBase(BaseModel):
    """Base task schema."""
    title: str
    description: Optional[str] = None
    priority: int = 0


class TaskCreate(TaskBase):
    """Schema for creating a task."""
    session_id: Optional[UUID] = None
    parent_task_id: Optional[UUID] = None
    metadata: Optional[Dict[str, Any]] = {}


class TaskUpdate(BaseModel):
    """Schema for updating a task."""
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[int] = None
    progress: Optional[float] = None
    result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None


class TaskResponse(TaskBase):
    """Schema for task response."""
    id: UUID
    session_id: Optional[UUID] = None
    parent_task_id: Optional[UUID] = None
    status: str
    progress: float
    result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    metadata: Optional[Dict[str, Any]] = None

    class Config:
        from_attributes = True


class ChatRequest(BaseModel):
    """Schema for chat request."""
    message: str
    session_id: Optional[UUID] = None
    context: Optional[Dict[str, Any]] = {}
    stream: bool = False


class ChatResponse(BaseModel):
    """Schema for chat response."""
    message: MessageResponse
    session_id: UUID
    tool_calls: Optional[List[Dict[str, Any]]] = []
    thoughts: Optional[List[str]] = []


class FileUploadResponse(BaseModel):
    """Schema for file upload response."""
    id: UUID
    filename: str
    original_filename: str
    content_type: str
    file_size: int
    created_at: datetime

    class Config:
        from_attributes = True


class AgentThought(BaseModel):
    """Schema for agent thinking process."""
    thought: str
    action: Optional[str] = None
    action_input: Optional[Dict[str, Any]] = None
    observation: Optional[str] = None


class ToolCall(BaseModel):
    """Schema for tool call."""
    id: str
    name: str
    arguments: Dict[str, Any]


class ToolResult(BaseModel):
    """Schema for tool result."""
    tool_call_id: str
    result: Any
    error: Optional[str] = None
