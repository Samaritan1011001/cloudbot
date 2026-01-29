"""Tool service for database operations."""
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from uuid import UUID

from sqlalchemy import select, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
import jsonschema

from app.models import Tool, ToolCredential
from app.schemas import ToolCreate, ToolUpdate, CredentialCreate
from app.core.encryption import encrypt_data, decrypt_data
from app.core.logging import get_logger

logger = get_logger(__name__)


class ToolService:
    """Service for tool-related database operations."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_tool(self, tool_data: ToolCreate, owner_id: Optional[UUID] = None) -> Tool:
        """Create a new tool."""
        tool = Tool(
            name=tool_data.name,
            display_name=tool_data.display_name or tool_data.name,
            description=tool_data.description,
            version=tool_data.version,
            category=tool_data.category,
            schema=tool_data.schema_.model_dump(),
            return_schema=tool_data.return_schema.model_dump() if tool_data.return_schema else None,
            implementation_type=tool_data.implementation_type,
            implementation_config=tool_data.implementation_config,
            requires_approval=tool_data.requires_approval,
            is_public=tool_data.is_public,
            owner_id=owner_id,
            metadata_=tool_data.metadata or {}
        )
        self.db.add(tool)
        await self.db.flush()
        await self.db.refresh(tool)
        logger.info("Tool created", tool_id=str(tool.id), name=tool.name)
        return tool

    async def get_tool(self, tool_id: UUID) -> Optional[Tool]:
        """Get a tool by ID."""
        result = await self.db.execute(select(Tool).where(Tool.id == tool_id))
        return result.scalar_one_or_none()

    async def get_tool_by_name(self, name: str) -> Optional[Tool]:
        """Get a tool by name."""
        result = await self.db.execute(select(Tool).where(Tool.name == name))
        return result.scalar_one_or_none()

    async def get_tools(
        self,
        user_id: Optional[UUID] = None,
        category: Optional[str] = None,
        enabled_only: bool = True,
        public_only: bool = True,
        skip: int = 0,
        limit: int = 100
    ) -> List[Tool]:
        """Get tools with optional filters."""
        query = select(Tool)
        conditions = []
        
        if enabled_only:
            conditions.append(Tool.is_enabled == True)
        
        if public_only:
            if user_id:
                conditions.append(or_(Tool.is_public == True, Tool.owner_id == user_id))
            else:
                conditions.append(Tool.is_public == True)
        
        if category:
            conditions.append(Tool.category == category)
        
        if conditions:
            query = query.where(and_(*conditions))
        
        query = query.order_by(Tool.name).offset(skip).limit(limit)
        result = await self.db.execute(query)
        return result.scalars().all()

    async def update_tool(self, tool: Tool, tool_data: ToolUpdate) -> Tool:
        """Update a tool."""
        update_data = tool_data.model_dump(exclude_unset=True, by_alias=True)
        for field, value in update_data.items():
            if field == 'schema':
                setattr(tool, 'schema', value)
            elif field == 'metadata':
                setattr(tool, 'metadata_', value)
            else:
                setattr(tool, field, value)
        await self.db.flush()
        await self.db.refresh(tool)
        logger.info("Tool updated", tool_id=str(tool.id))
        return tool

    async def delete_tool(self, tool: Tool) -> None:
        """Delete a tool."""
        await self.db.delete(tool)
        await self.db.flush()
        logger.info("Tool deleted", tool_id=str(tool.id))

    async def validate_parameters(self, tool: Tool, parameters: dict) -> tuple[bool, Optional[str]]:
        """Validate parameters against tool schema."""
        try:
            jsonschema.validate(parameters, tool.schema)
            return True, None
        except jsonschema.ValidationError as e:
            return False, str(e.message)

    async def get_categories(self) -> List[str]:
        """Get all unique tool categories."""
        result = await self.db.execute(
            select(Tool.category).where(Tool.category.isnot(None)).distinct()
        )
        return [r[0] for r in result.all()]

    # Credential operations
    async def create_credential(
        self,
        user_id: UUID,
        credential_data: CredentialCreate
    ) -> ToolCredential:
        """Create a tool credential."""
        encrypted_value = encrypt_data(credential_data.value)
        expires_at = None
        if credential_data.expires_days:
            expires_at = datetime.now(timezone.utc) + timedelta(days=credential_data.expires_days)
        
        credential = ToolCredential(
            tool_id=credential_data.tool_id,
            user_id=user_id,
            credential_name=credential_data.credential_name,
            encrypted_value=encrypted_value,
            expires_at=expires_at
        )
        self.db.add(credential)
        await self.db.flush()
        await self.db.refresh(credential)
        logger.info("Credential created", credential_id=str(credential.id), tool_id=str(credential_data.tool_id))
        return credential

    async def get_credential(
        self,
        tool_id: UUID,
        user_id: UUID,
        credential_name: str
    ) -> Optional[str]:
        """Get decrypted credential value."""
        result = await self.db.execute(
            select(ToolCredential).where(
                and_(
                    ToolCredential.tool_id == tool_id,
                    ToolCredential.user_id == user_id,
                    ToolCredential.credential_name == credential_name
                )
            )
        )
        credential = result.scalar_one_or_none()
        if not credential:
            return None
        if credential.expires_at and credential.expires_at < datetime.now(timezone.utc):
            return None
        return decrypt_data(credential.encrypted_value)

    async def get_user_credentials(self, user_id: UUID, tool_id: Optional[UUID] = None) -> List[ToolCredential]:
        """Get all credentials for a user."""
        query = select(ToolCredential).where(ToolCredential.user_id == user_id)
        if tool_id:
            query = query.where(ToolCredential.tool_id == tool_id)
        result = await self.db.execute(query)
        return result.scalars().all()

    async def delete_credential(self, credential_id: UUID, user_id: UUID) -> bool:
        """Delete a credential."""
        result = await self.db.execute(
            select(ToolCredential).where(
                and_(ToolCredential.id == credential_id, ToolCredential.user_id == user_id)
            )
        )
        credential = result.scalar_one_or_none()
        if credential:
            await self.db.delete(credential)
            await self.db.flush()
            logger.info("Credential deleted", credential_id=str(credential_id))
            return True
        return False
