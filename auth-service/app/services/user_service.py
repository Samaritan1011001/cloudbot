"""User service for database operations."""
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from uuid import UUID
import hashlib

from sqlalchemy import select, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import User, Role, APIKey, RefreshToken, AuditLog
from app.schemas import UserCreate, UserUpdate
from app.core.security import get_password_hash, verify_password, generate_api_key


class UserService:
    """Service for user-related database operations."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, user_id: UUID) -> Optional[User]:
        """Get user by ID."""
        result = await self.db.execute(
            select(User)
            .options(selectinload(User.roles))
            .where(User.id == user_id)
        )
        return result.scalar_one_or_none()

    async def get_by_email(self, email: str) -> Optional[User]:
        """Get user by email."""
        result = await self.db.execute(
            select(User)
            .options(selectinload(User.roles))
            .where(User.email == email)
        )
        return result.scalar_one_or_none()

    async def get_by_username(self, username: str) -> Optional[User]:
        """Get user by username."""
        result = await self.db.execute(
            select(User)
            .options(selectinload(User.roles))
            .where(User.username == username)
        )
        return result.scalar_one_or_none()

    async def get_by_username_or_email(self, identifier: str) -> Optional[User]:
        """Get user by username or email."""
        result = await self.db.execute(
            select(User)
            .options(selectinload(User.roles))
            .where(or_(User.username == identifier, User.email == identifier))
        )
        return result.scalar_one_or_none()

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 100,
        is_active: Optional[bool] = None
    ) -> List[User]:
        """Get all users with pagination."""
        query = select(User).options(selectinload(User.roles))
        if is_active is not None:
            query = query.where(User.is_active == is_active)
        query = query.offset(skip).limit(limit)
        result = await self.db.execute(query)
        return result.scalars().all()

    async def create(self, user_data: UserCreate) -> User:
        """Create a new user."""
        user = User(
            email=user_data.email,
            username=user_data.username,
            full_name=user_data.full_name,
            password_hash=get_password_hash(user_data.password),
        )
        
        # Assign default 'user' role
        default_role = await self.get_role_by_name("user")
        if default_role:
            user.roles.append(default_role)
        
        self.db.add(user)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    async def update(self, user: User, user_data: UserUpdate) -> User:
        """Update a user."""
        update_data = user_data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(user, field, value)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    async def delete(self, user: User) -> None:
        """Delete a user."""
        await self.db.delete(user)
        await self.db.flush()

    async def update_password(self, user: User, new_password: str) -> User:
        """Update user's password."""
        user.password_hash = get_password_hash(new_password)
        await self.db.flush()
        return user

    async def update_last_login(self, user: User) -> User:
        """Update user's last login timestamp."""
        user.last_login = datetime.now(timezone.utc)
        await self.db.flush()
        return user

    async def verify_user(self, user: User) -> User:
        """Mark user as verified."""
        user.is_verified = True
        await self.db.flush()
        return user

    async def authenticate(self, username: str, password: str) -> Optional[User]:
        """Authenticate a user."""
        user = await self.get_by_username_or_email(username)
        if not user:
            return None
        if not verify_password(password, user.password_hash):
            return None
        return user

    # Role operations
    async def get_role_by_id(self, role_id: UUID) -> Optional[Role]:
        """Get role by ID."""
        result = await self.db.execute(select(Role).where(Role.id == role_id))
        return result.scalar_one_or_none()

    async def get_role_by_name(self, name: str) -> Optional[Role]:
        """Get role by name."""
        result = await self.db.execute(select(Role).where(Role.name == name))
        return result.scalar_one_or_none()

    async def get_all_roles(self) -> List[Role]:
        """Get all roles."""
        result = await self.db.execute(select(Role))
        return result.scalars().all()

    async def create_role(self, name: str, description: str = None, permissions: List[str] = None) -> Role:
        """Create a new role."""
        role = Role(name=name, description=description, permissions=permissions or [])
        self.db.add(role)
        await self.db.flush()
        await self.db.refresh(role)
        return role

    async def assign_roles(self, user: User, role_ids: List[UUID]) -> User:
        """Assign roles to a user."""
        roles = []
        for role_id in role_ids:
            role = await self.get_role_by_id(role_id)
            if role:
                roles.append(role)
        user.roles = roles
        await self.db.flush()
        await self.db.refresh(user)
        return user

    # Refresh token operations
    async def create_refresh_token(self, user: User, token: str, expires_at: datetime) -> RefreshToken:
        """Create a refresh token record."""
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        refresh_token = RefreshToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=expires_at
        )
        self.db.add(refresh_token)
        await self.db.flush()
        return refresh_token

    async def get_refresh_token(self, token: str) -> Optional[RefreshToken]:
        """Get refresh token by token string."""
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        result = await self.db.execute(
            select(RefreshToken)
            .options(selectinload(RefreshToken.user))
            .where(
                RefreshToken.token_hash == token_hash,
                RefreshToken.is_revoked == False,
                RefreshToken.expires_at > datetime.now(timezone.utc)
            )
        )
        return result.scalar_one_or_none()

    async def revoke_refresh_token(self, token: str) -> None:
        """Revoke a refresh token."""
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        result = await self.db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        refresh_token = result.scalar_one_or_none()
        if refresh_token:
            refresh_token.is_revoked = True
            refresh_token.revoked_at = datetime.now(timezone.utc)
            await self.db.flush()

    async def revoke_all_user_tokens(self, user_id: UUID) -> None:
        """Revoke all refresh tokens for a user."""
        result = await self.db.execute(
            select(RefreshToken).where(
                RefreshToken.user_id == user_id,
                RefreshToken.is_revoked == False
            )
        )
        tokens = result.scalars().all()
        for token in tokens:
            token.is_revoked = True
            token.revoked_at = datetime.now(timezone.utc)
        await self.db.flush()

    # API Key operations
    async def create_api_key(
        self,
        user: User,
        name: str,
        permissions: List[str] = None,
        expires_days: Optional[int] = None
    ) -> tuple[APIKey, str]:
        """Create an API key for a user."""
        key, key_hash, prefix = generate_api_key()
        expires_at = None
        if expires_days:
            expires_at = datetime.now(timezone.utc) + timedelta(days=expires_days)
        
        api_key = APIKey(
            user_id=user.id,
            name=name,
            key_hash=key_hash,
            key_prefix=prefix,
            permissions=permissions or [],
            expires_at=expires_at
        )
        self.db.add(api_key)
        await self.db.flush()
        await self.db.refresh(api_key)
        return api_key, key

    async def get_api_key_by_key(self, key: str) -> Optional[APIKey]:
        """Get API key by key string."""
        prefix = key[:8]
        key_hash = hashlib.sha256(key.encode()).hexdigest()
        result = await self.db.execute(
            select(APIKey)
            .options(selectinload(APIKey.user))
            .where(
                APIKey.key_prefix == prefix,
                APIKey.key_hash == key_hash,
                APIKey.is_active == True
            )
        )
        api_key = result.scalar_one_or_none()
        if api_key and api_key.expires_at and api_key.expires_at < datetime.now(timezone.utc):
            return None
        return api_key

    async def get_user_api_keys(self, user_id: UUID) -> List[APIKey]:
        """Get all API keys for a user."""
        result = await self.db.execute(
            select(APIKey).where(APIKey.user_id == user_id)
        )
        return result.scalars().all()

    async def revoke_api_key(self, api_key_id: UUID, user_id: UUID) -> bool:
        """Revoke an API key."""
        result = await self.db.execute(
            select(APIKey).where(
                APIKey.id == api_key_id,
                APIKey.user_id == user_id
            )
        )
        api_key = result.scalar_one_or_none()
        if api_key:
            api_key.is_active = False
            await self.db.flush()
            return True
        return False

    # Audit logging
    async def create_audit_log(
        self,
        user_id: Optional[UUID],
        action: str,
        resource_type: str,
        resource_id: Optional[UUID] = None,
        details: dict = None,
        ip_address: str = None,
        user_agent: str = None
    ) -> AuditLog:
        """Create an audit log entry."""
        audit_log = AuditLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details or {},
            ip_address=ip_address,
            user_agent=user_agent
        )
        self.db.add(audit_log)
        await self.db.flush()
        return audit_log
