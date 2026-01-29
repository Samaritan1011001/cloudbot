"""Pydantic schemas for Execution Manager."""
from datetime import datetime
from typing import Optional, Dict, Any
from uuid import UUID
from pydantic import BaseModel


class ExecutionCreate(BaseModel):
    """Schema for creating an execution."""
    tool_id: UUID
    task_id: Optional[UUID] = None
    input_params: Dict[str, Any]
    metadata: Optional[Dict[str, Any]] = {}


class ExecutionUpdate(BaseModel):
    """Schema for updating an execution."""
    status: Optional[str] = None
    output_result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    error_traceback: Optional[str] = None
    resource_usage: Optional[Dict[str, Any]] = None


class ExecutionResponse(BaseModel):
    """Schema for execution response."""
    id: UUID
    task_id: Optional[UUID] = None
    tool_id: Optional[UUID] = None
    user_id: Optional[UUID] = None
    status: str
    input_params: Dict[str, Any]
    output_result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    execution_time_ms: Optional[int] = None
    resource_usage: Optional[Dict[str, Any]] = None
    sandbox_id: Optional[str] = None
    created_at: datetime
    metadata: Optional[Dict[str, Any]] = None

    class Config:
        from_attributes = True


class ExecutionSubmit(BaseModel):
    """Schema for submitting an execution."""
    tool_name: str
    parameters: Dict[str, Any]
    task_id: Optional[UUID] = None
    async_execution: bool = True
