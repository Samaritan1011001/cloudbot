"""Credential management endpoints."""
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from app.schemas import CredentialCreate, CredentialResponse
from app.services import ToolService
from app.api.deps import get_tool_service, get_current_user_id
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("", response_model=CredentialResponse, status_code=status.HTTP_201_CREATED)
async def create_credential(
    credential_data: CredentialCreate,
    user_id: UUID = Depends(get_current_user_id),
    tool_service: ToolService = Depends(get_tool_service)
):
    """Create a new credential for a tool."""
    tool = await tool_service.get_tool(credential_data.tool_id)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    
    credential = await tool_service.create_credential(user_id, credential_data)
    return CredentialResponse(
        id=credential.id, tool_id=credential.tool_id, credential_name=credential.credential_name,
        created_at=credential.created_at, updated_at=credential.updated_at, expires_at=credential.expires_at
    )


@router.get("", response_model=List[CredentialResponse])
async def list_credentials(
    tool_id: Optional[UUID] = None,
    user_id: UUID = Depends(get_current_user_id),
    tool_service: ToolService = Depends(get_tool_service)
):
    """List all credentials for the current user."""
    credentials = await tool_service.get_user_credentials(user_id, tool_id)
    return [
        CredentialResponse(
            id=c.id, tool_id=c.tool_id, credential_name=c.credential_name,
            created_at=c.created_at, updated_at=c.updated_at, expires_at=c.expires_at
        ) for c in credentials
    ]


@router.delete("/{credential_id}")
async def delete_credential(
    credential_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    tool_service: ToolService = Depends(get_tool_service)
):
    """Delete a credential."""
    success = await tool_service.delete_credential(credential_id, user_id)
    if not success:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credential not found")
    return {"message": "Credential deleted"}
