"""SQLAlchemy models for Tool Registry."""
from datetime import datetime
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import UUID, JSONB, BYTEA
from sqlalchemy.orm import relationship
import uuid
from app.core.database import Base


class Tool(Base):
    """Tool definition model."""
    __tablename__ = "tools"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), unique=True, nullable=False, index=True)
    display_name = Column(String(255))
    description = Column(Text)
    version = Column(String(50), default='1.0.0')
    category = Column(String(100), index=True)
    schema = Column(JSONB, nullable=False)
    return_schema = Column(JSONB)
    implementation_type = Column(String(50), nullable=False)
    implementation_config = Column(JSONB, nullable=False)
    requires_approval = Column(Boolean, default=False)
    is_enabled = Column(Boolean, default=True)
    is_public = Column(Boolean, default=True)
    owner_id = Column(UUID(as_uuid=True))
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    metadata_ = Column('metadata', JSONB, default={})

    credentials = relationship("ToolCredential", back_populates="tool", cascade="all, delete-orphan")


class ToolCredential(Base):
    """Tool credential model."""
    __tablename__ = "tool_credentials"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tool_id = Column(UUID(as_uuid=True), ForeignKey('tools.id', ondelete='CASCADE'), nullable=False)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    credential_name = Column(String(255), nullable=False)
    encrypted_value = Column(BYTEA, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    expires_at = Column(DateTime)

    tool = relationship("Tool", back_populates="credentials")
