"""Tool management endpoints."""
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from app.schemas import ToolCreate, ToolUpdate, ToolResponse, ToolSummary
from app.services import ToolService
from app.api.deps import get_tool_service, get_current_user_id, get_current_user
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("", response_model=ToolResponse, status_code=status.HTTP_201_CREATED)
async def create_tool(
    tool_data: ToolCreate,
    user_id: UUID = Depends(get_current_user_id),
    tool_service: ToolService = Depends(get_tool_service)
):
    """Create a new tool."""
    existing = await tool_service.get_tool_by_name(tool_data.name)
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tool with this name already exists")
    
    tool = await tool_service.create_tool(tool_data, owner_id=user_id)
    return ToolResponse(
        id=tool.id, name=tool.name, display_name=tool.display_name, description=tool.description,
        category=tool.category, version=tool.version, schema=tool.schema, return_schema=tool.return_schema,
        implementation_type=tool.implementation_type, implementation_config=tool.implementation_config,
        requires_approval=tool.requires_approval, is_enabled=tool.is_enabled, is_public=tool.is_public,
        owner_id=tool.owner_id, created_at=tool.created_at, updated_at=tool.updated_at, metadata=tool.metadata_
    )


@router.get("", response_model=List[ToolSummary])
async def list_tools(
    category: Optional[str] = None,
    enabled_only: bool = True,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    user_id: UUID = Depends(get_current_user_id),
    tool_service: ToolService = Depends(get_tool_service)
):
    """List all available tools."""
    tools = await tool_service.get_tools(
        user_id=user_id, category=category, enabled_only=enabled_only,
        public_only=True, skip=skip, limit=limit
    )
    return [
        ToolSummary(
            id=t.id, name=t.name, display_name=t.display_name, description=t.description,
            category=t.category, version=t.version, implementation_type=t.implementation_type,
            is_enabled=t.is_enabled, is_public=t.is_public
        ) for t in tools
    ]


@router.get("/categories")
async def list_categories(
    tool_service: ToolService = Depends(get_tool_service)
):
    """List all tool categories."""
    categories = await tool_service.get_categories()
    return {"categories": categories}


@router.get("/{tool_id}", response_model=ToolResponse)
async def get_tool(
    tool_id: UUID,
    tool_service: ToolService = Depends(get_tool_service)
):
    """Get a specific tool."""
    tool = await tool_service.get_tool(tool_id)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    return ToolResponse(
        id=tool.id, name=tool.name, display_name=tool.display_name, description=tool.description,
        category=tool.category, version=tool.version, schema=tool.schema, return_schema=tool.return_schema,
        implementation_type=tool.implementation_type, implementation_config=tool.implementation_config,
        requires_approval=tool.requires_approval, is_enabled=tool.is_enabled, is_public=tool.is_public,
        owner_id=tool.owner_id, created_at=tool.created_at, updated_at=tool.updated_at, metadata=tool.metadata_
    )


@router.get("/name/{name}", response_model=ToolResponse)
async def get_tool_by_name(
    name: str,
    tool_service: ToolService = Depends(get_tool_service)
):
    """Get a tool by name."""
    tool = await tool_service.get_tool_by_name(name)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    return ToolResponse(
        id=tool.id, name=tool.name, display_name=tool.display_name, description=tool.description,
        category=tool.category, version=tool.version, schema=tool.schema, return_schema=tool.return_schema,
        implementation_type=tool.implementation_type, implementation_config=tool.implementation_config,
        requires_approval=tool.requires_approval, is_enabled=tool.is_enabled, is_public=tool.is_public,
        owner_id=tool.owner_id, created_at=tool.created_at, updated_at=tool.updated_at, metadata=tool.metadata_
    )


@router.put("/{tool_id}", response_model=ToolResponse)
async def update_tool(
    tool_id: UUID,
    tool_data: ToolUpdate,
    user_id: UUID = Depends(get_current_user_id),
    current_user: dict = Depends(get_current_user),
    tool_service: ToolService = Depends(get_tool_service)
):
    """Update a tool."""
    tool = await tool_service.get_tool(tool_id)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    
    if tool.owner_id != user_id and not current_user.get("is_superuser"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to update this tool")
    
    updated_tool = await tool_service.update_tool(tool, tool_data)
    return ToolResponse(
        id=updated_tool.id, name=updated_tool.name, display_name=updated_tool.display_name,
        description=updated_tool.description, category=updated_tool.category, version=updated_tool.version,
        schema=updated_tool.schema, return_schema=updated_tool.return_schema,
        implementation_type=updated_tool.implementation_type, implementation_config=updated_tool.implementation_config,
        requires_approval=updated_tool.requires_approval, is_enabled=updated_tool.is_enabled,
        is_public=updated_tool.is_public, owner_id=updated_tool.owner_id, created_at=updated_tool.created_at,
        updated_at=updated_tool.updated_at, metadata=updated_tool.metadata_
    )


@router.delete("/{tool_id}")
async def delete_tool(
    tool_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    current_user: dict = Depends(get_current_user),
    tool_service: ToolService = Depends(get_tool_service)
):
    """Delete a tool."""
    tool = await tool_service.get_tool(tool_id)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    
    if tool.owner_id != user_id and not current_user.get("is_superuser"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this tool")
    
    await tool_service.delete_tool(tool)
    return {"message": "Tool deleted"}


@router.post("/{tool_id}/validate")
async def validate_parameters(
    tool_id: UUID,
    parameters: dict,
    tool_service: ToolService = Depends(get_tool_service)
):
    """Validate parameters against tool schema."""
    tool = await tool_service.get_tool(tool_id)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    
    valid, error = await tool_service.validate_parameters(tool, parameters)
    return {"valid": valid, "error": error}
