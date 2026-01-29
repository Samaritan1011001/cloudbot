"""Pydantic schemas for Tool Registry."""
from datetime import datetime
from typing import Optional, Dict, Any, List
from uuid import UUID
from pydantic import BaseModel, Field


class ToolSchema(BaseModel):
    """Tool parameter schema."""
    type: str = "object"
    properties: Dict[str, Any] = {}
    required: List[str] = []


class ToolBase(BaseModel):
    """Base tool schema."""
    name: str = Field(..., min_length=1, max_length=255)
    display_name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None


class ToolCreate(ToolBase):
    """Schema for creating a tool."""
    version: str = "1.0.0"
    schema_: ToolSchema = Field(..., alias="schema")
    return_schema: Optional[ToolSchema] = None
    implementation_type: str  # 'builtin', 'docker', 'api', 'script'
    implementation_config: Dict[str, Any]
    requires_approval: bool = False
    is_public: bool = True
    metadata: Optional[Dict[str, Any]] = {}

    class Config:
        populate_by_name = True


class ToolUpdate(BaseModel):
    """Schema for updating a tool."""
    display_name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    version: Optional[str] = None
    schema_: Optional[ToolSchema] = Field(None, alias="schema")
    return_schema: Optional[ToolSchema] = None
    implementation_config: Optional[Dict[str, Any]] = None
    requires_approval: Optional[bool] = None
    is_enabled: Optional[bool] = None
    is_public: Optional[bool] = None

    class Config:
        populate_by_name = True


class ToolResponse(ToolBase):
    """Schema for tool response."""
    id: UUID
    version: str
    schema_: Dict[str, Any] = Field(..., alias="schema")
    return_schema: Optional[Dict[str, Any]] = None
    implementation_type: str
    implementation_config: Dict[str, Any]
    requires_approval: bool
    is_enabled: bool
    is_public: bool
    owner_id: Optional[UUID] = None
    created_at: datetime
    updated_at: datetime
    metadata: Optional[Dict[str, Any]] = None

    class Config:
        from_attributes = True
        populate_by_name = True


class ToolSummary(BaseModel):
    """Summary schema for tool listing."""
    id: UUID
    name: str
    display_name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    version: str
    implementation_type: str
    is_enabled: bool
    is_public: bool

    class Config:
        from_attributes = True


class CredentialCreate(BaseModel):
    """Schema for creating a credential."""
    tool_id: UUID
    credential_name: str = Field(..., min_length=1, max_length=255)
    value: str
    expires_days: Optional[int] = None


class CredentialResponse(BaseModel):
    """Schema for credential response."""
    id: UUID
    tool_id: UUID
    credential_name: str
    created_at: datetime
    updated_at: datetime
    expires_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ToolExecution(BaseModel):
    """Schema for tool execution request."""
    tool_name: str
    parameters: Dict[str, Any] = {}
    user_id: Optional[UUID] = None
