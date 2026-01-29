"""Role management endpoints."""
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Request

from app.schemas import RoleCreate, RoleUpdate, RoleResponse
from app.services import UserService
from app.api.deps import get_user_service, get_current_superuser
from app.models import User
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.get("", response_model=List[RoleResponse])
async def list_roles(
    current_user: User = Depends(get_current_superuser),
    user_service: UserService = Depends(get_user_service)
):
    """List all roles (superuser only)."""
    roles = await user_service.get_all_roles()
    return [
        RoleResponse(
            id=role.id,
            name=role.name,
            description=role.description,
            permissions=role.permissions,
            created_at=role.created_at,
            updated_at=role.updated_at
        )
        for role in roles
    ]


@router.post("", response_model=RoleResponse, status_code=status.HTTP_201_CREATED)
async def create_role(
    role_data: RoleCreate,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    user_service: UserService = Depends(get_user_service)
):
    """Create a new role (superuser only)."""
    # Check if role already exists
    existing_role = await user_service.get_role_by_name(role_data.name)
    if existing_role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role with this name already exists"
        )
    
    role = await user_service.create_role(
        role_data.name,
        role_data.description,
        role_data.permissions
    )
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="role.create",
        resource_type="role",
        resource_id=role.id,
        details=role_data.model_dump(),
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("Role created", role_id=str(role.id), admin_id=str(current_user.id))
    
    return RoleResponse(
        id=role.id,
        name=role.name,
        description=role.description,
        permissions=role.permissions,
        created_at=role.created_at,
        updated_at=role.updated_at
    )


@router.get("/{role_id}", response_model=RoleResponse)
async def get_role(
    role_id: UUID,
    current_user: User = Depends(get_current_superuser),
    user_service: UserService = Depends(get_user_service)
):
    """Get a specific role (superuser only)."""
    role = await user_service.get_role_by_id(role_id)
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Role not found"
        )
    
    return RoleResponse(
        id=role.id,
        name=role.name,
        description=role.description,
        permissions=role.permissions,
        created_at=role.created_at,
        updated_at=role.updated_at
    )
