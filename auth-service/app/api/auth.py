"""Authentication endpoints."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordRequestForm

from app.schemas import (
    Token, TokenRefresh, LoginRequest, UserCreate, UserResponse,
    APIKeyCreate, APIKeyCreated, APIKeyResponse
)
from app.services import UserService
from app.api.deps import get_user_service, get_current_user
from app.models import User
from app.core.security import create_access_token, create_refresh_token, decode_token
from app.core.config import settings
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    user_data: UserCreate,
    request: Request,
    user_service: UserService = Depends(get_user_service)
):
    """Register a new user."""
    # Check if user already exists
    existing_user = await user_service.get_by_email(user_data.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    existing_user = await user_service.get_by_username(user_data.username)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken"
        )
    
    user = await user_service.create(user_data)
    
    # Create audit log
    await user_service.create_audit_log(
        user_id=user.id,
        action="user.register",
        resource_type="user",
        resource_id=user.id,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User registered", user_id=str(user.id), username=user.username)
    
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


@router.post("/login", response_model=Token)
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    user_service: UserService = Depends(get_user_service)
):
    """Login and get access token."""
    user = await user_service.authenticate(form_data.username, form_data.password)
    if not user:
        await user_service.create_audit_log(
            user_id=None,
            action="user.login_failed",
            resource_type="auth",
            details={"username": form_data.username},
            ip_address=request.client.host if request.client else None,
            user_agent=request.headers.get("user-agent")
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated"
        )
    
    # Update last login
    await user_service.update_last_login(user)
    
    # Create tokens
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    refresh_token_expires = timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    
    token_data = {
        "sub": str(user.id),
        "username": user.username,
        "email": user.email,
        "roles": [r.name for r in user.roles]
    }
    
    access_token = create_access_token(token_data, access_token_expires)
    refresh_token = create_refresh_token(token_data, refresh_token_expires)
    
    # Store refresh token
    await user_service.create_refresh_token(
        user,
        refresh_token,
        datetime.now(timezone.utc) + refresh_token_expires
    )
    
    # Create audit log
    await user_service.create_audit_log(
        user_id=user.id,
        action="user.login",
        resource_type="auth",
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User logged in", user_id=str(user.id), username=user.username)
    
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )


@router.post("/refresh", response_model=Token)
async def refresh_token(
    token_data: TokenRefresh,
    request: Request,
    user_service: UserService = Depends(get_user_service)
):
    """Refresh access token using refresh token."""
    # Verify refresh token
    payload = decode_token(token_data.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token"
        )
    
    # Check if token is in database and not revoked
    stored_token = await user_service.get_refresh_token(token_data.refresh_token)
    if not stored_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token not found or expired"
        )
    
    user = stored_token.user
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated"
        )
    
    # Revoke old refresh token
    await user_service.revoke_refresh_token(token_data.refresh_token)
    
    # Create new tokens
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    refresh_token_expires = timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    
    new_token_data = {
        "sub": str(user.id),
        "username": user.username,
        "email": user.email,
        "roles": [r.name for r in user.roles]
    }
    
    access_token = create_access_token(new_token_data, access_token_expires)
    new_refresh_token = create_refresh_token(new_token_data, refresh_token_expires)
    
    # Store new refresh token
    await user_service.create_refresh_token(
        user,
        new_refresh_token,
        datetime.now(timezone.utc) + refresh_token_expires
    )
    
    logger.info("Token refreshed", user_id=str(user.id))
    
    return Token(
        access_token=access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )


@router.post("/logout")
async def logout(
    request: Request,
    token_data: TokenRefresh,
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """Logout and revoke refresh token."""
    await user_service.revoke_refresh_token(token_data.refresh_token)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.logout",
        resource_type="auth",
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User logged out", user_id=str(current_user.id))
    
    return {"message": "Successfully logged out"}


@router.post("/logout/all")
async def logout_all(
    request: Request,
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """Logout from all devices by revoking all refresh tokens."""
    await user_service.revoke_all_user_tokens(current_user.id)
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="user.logout_all",
        resource_type="auth",
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("User logged out from all devices", user_id=str(current_user.id))
    
    return {"message": "Successfully logged out from all devices"}


@router.post("/api-keys", response_model=APIKeyCreated, status_code=status.HTTP_201_CREATED)
async def create_api_key(
    key_data: APIKeyCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """Create a new API key."""
    api_key, key = await user_service.create_api_key(
        current_user,
        key_data.name,
        key_data.permissions,
        key_data.expires_days
    )
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="api_key.create",
        resource_type="api_key",
        resource_id=api_key.id,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("API key created", user_id=str(current_user.id), key_id=str(api_key.id))
    
    return APIKeyCreated(
        id=api_key.id,
        name=api_key.name,
        key=key,
        key_prefix=api_key.key_prefix,
        permissions=api_key.permissions,
        is_active=api_key.is_active,
        created_at=api_key.created_at,
        expires_at=api_key.expires_at,
        last_used_at=api_key.last_used_at
    )


@router.get("/api-keys", response_model=list[APIKeyResponse])
async def list_api_keys(
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """List all API keys for the current user."""
    api_keys = await user_service.get_user_api_keys(current_user.id)
    return [
        APIKeyResponse(
            id=key.id,
            name=key.name,
            key_prefix=key.key_prefix,
            permissions=key.permissions,
            is_active=key.is_active,
            created_at=key.created_at,
            expires_at=key.expires_at,
            last_used_at=key.last_used_at
        )
        for key in api_keys
    ]


@router.delete("/api-keys/{key_id}")
async def revoke_api_key(
    key_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    user_service: UserService = Depends(get_user_service)
):
    """Revoke an API key."""
    from uuid import UUID
    try:
        key_uuid = UUID(key_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid key ID format"
        )
    
    success = await user_service.revoke_api_key(key_uuid, current_user.id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API key not found"
        )
    
    await user_service.create_audit_log(
        user_id=current_user.id,
        action="api_key.revoke",
        resource_type="api_key",
        resource_id=key_uuid,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent")
    )
    
    logger.info("API key revoked", user_id=str(current_user.id), key_id=str(key_uuid))
    
    return {"message": "API key revoked"}
