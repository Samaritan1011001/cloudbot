"""User management endpoints."""
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query, Request

from app.schemas import (
    UserResponse, UserUpdate, PasswordChange, RoleAssignment
)
from app.services import UserService
from app.api.deps import (
    get_user_service, get_current_user, get_current_superuser, require_permissions
)
from app.models import User
from app.core.security import verify_password
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: User = Depends(get_current_user)
):
    """Get current user information."""
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        username=current_user.username,
        full_name=current_user.full_name,
        is_active=current_user.is_active,
        is_verified=current_user.is_verified,
        is_superuser=current_user.is_superuser,
        created_at=current_user.created_at,
        updated_at=current_user.updated_at,
        last_login=current_user.last_login,
        roles=[r.name for r in current_user.roles],
        permissions=current_user.permissions
    )


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    user_data: UserUpdate,
    request: Request,
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """Update current user information."""
    # Don't allow users to change their own active status
    if user_data.is_active is not None and not current_user.is_superuser:
        user_data.is_active = None
    
    # Check for duplicate email
    if user_data.email and user_data.email != current_user.email:
        existing = await user_service.get_by_email(user_data.email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
    
    # Check for duplicate username
    if user_data.username and user_data.username != current_user.username:
        existing = await user_service.get_by_username(user_data.username)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already taken"
            )
    
    updated_user = await user_service.update(current_user, user_data)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.update",
        resource_type="user",
        resource_id=current_user.id,
        details=user_data.model_dump(exclude_unset=True),
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User updated", user_id=str(current_user.id))
    
    return UserResponse(
        id=updated_user.id,
        email=updated_user.email,
        username=updated_user.username,
        full_name=updated_user.full_name,
        is_active=updated_user.is_active,
        is_verified=updated_user.is_verified,
        is_superuser=updated_user.is_superuser,
        created_at=updated_user.created_at,
        updated_at=updated_user.updated_at,
        last_login=updated_user.last_login,
        roles=[r.name for r in updated_user.roles],
        permissions=updated_user.permissions
    )


@router.post("/me/password")
async def change_password(
    password_data: PasswordChange,
    request: Request,
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """Change current user's password."""
    if not verify_password(password_data.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password"
        )
    
    await user_service.update_password(current_user, password_data.new_password)
    
    # Revoke all existing tokens for security
    await user_service.revoke_all_user_tokens(current_user.id)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.password_change",
        resource_type="user",
        resource_id=current_user.id,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("Password changed", user_id=str(current_user.id))
    
    return {"message": "Password changed successfully. Please login again."}


@router.get("", response_model=List[UserResponse])
async def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=100),
    is_active: Optional[bool] = None,
    current_user: User = Depends(require_permissions("users:read")),
    user_service: UserService = Depends(get_user_service)
):
    """List all users (admin only)."""
    users = await user_service.get_all(skip=skip, limit=limit, is_active=is_active)
    return [
        UserResponse(
            id=user.id,
            email=user.email,
            username=user.username,
            full_name=user.full_name,
            is_active=user.is_active,
            is_verified=user.is_verified,
            is_superuser=user.is_superuser,
            created_at=user.created_at,
            updated_at=user.updated_at,
            last_login=user.last_login,
            roles=[r.name for r in user.roles],
            permissions=user.permissions
        )
        for user in users
    ]


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: UUID,
    current_user: User = Depends(require_permissions("users:read")),
    user_service: UserService = Depends(get_user_service)
):
    """Get a specific user by ID (admin only)."""
    user = await user_service.get_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    return UserResponse(
        id=user.id,
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        is_active=user.is_active,
        is_verified=user.is_verified,
        is_superuser=user.is_superuser,
        created_at=user.created_at,
        updated_at=user.updated_at,
        last_login=user.last_login,
        roles=[r.name for r in user.roles],
        permissions=user.permissions
    )


@router.put("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: UUID,
    user_data: UserUpdate,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    user_service: UserService = Depends(get_user_service)
):
    """Update a user (superuser only)."""
    user = await user_service.get_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Check for duplicate email
    if user_data.email and user_data.email != user.email:
        existing = await user_service.get_by_email(user_data.email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
    
    # Check for duplicate username
    if user_data.username and user_data.username != user.username:
        existing = await user_service.get_by_username(user_data.username)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already taken"
            )
    
    updated_user = await user_service.update(user, user_data)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.admin_update",
        resource_type="user",
        resource_id=user_id,
        details=user_data.model_dump(exclude_unset=True),
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User updated by admin", user_id=str(user_id), admin_id=str(current_user.id))
    
    return UserResponse(
        id=updated_user.id,
        email=updated_user.email,
        username=updated_user.username,
        full_name=updated_user.full_name,
        is_active=updated_user.is_active,
        is_verified=updated_user.is_verified,
        is_superuser=updated_user.is_superuser,
        created_at=updated_user.created_at,
        updated_at=updated_user.updated_at,
        last_login=updated_user.last_login,
        roles=[r.name for r in updated_user.roles],
        permissions=updated_user.permissions
    )


@router.delete("/{user_id}")
async def delete_user(
    user_id: UUID,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    user_service: UserService = Depends(get_user_service)
):
    """Delete a user (superuser only)."""
    if user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete yourself"
        )
    
    user = await user_service.get_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    await user_service.delete(user)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.delete",
        resource_type="user",
        resource_id=user_id,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User deleted", user_id=str(user_id), admin_id=str(current_user.id))
    
    return {"message": "User deleted"}


@router.put("/{user_id}/roles", response_model=UserResponse)
async def assign_user_roles(
    user_id: UUID,
    role_data: RoleAssignment,
    request: Request,
    current_user: User = Depends(get_current_superuser),
    user_service: UserService = Depends(get_user_service)
):
    """Assign roles to a user (superuser only)."""
    user = await user_service.get_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    updated_user = await user_service.assign_roles(user, role_data.role_ids)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.roles_assign",
        resource_type="user",
        resource_id=user_id,
        details={"role_ids": [str(r) for r in role_data.role_ids]},
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("Roles assigned to user", user_id=str(user_id), admin_id=str(current_user.id))
    
    return UserResponse(
        id=updated_user.id,
        email=updated_user.email,
        username=updated_user.username,
        full_name=updated_user.full_name,
        is_active=updated_user.is_active,
        is_verified=updated_user.is_verified,
        is_superuser=updated_user.is_superuser,
        created_at=updated_user.created_at,
        updated_at=updated_user.updated_at,
        last_login=updated_user.last_login,
        roles=[r.name for r in updated_user.roles],
        permissions=updated_user.permissions
    )
