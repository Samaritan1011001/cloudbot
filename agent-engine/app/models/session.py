"""SQLAlchemy models for Agent Engine."""
from datetime import datetime
from typing import Optional, List
from sqlalchemy import (
    Column, String, Boolean, DateTime, ForeignKey, Text, Integer, Float
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
import uuid

from app.core.database import Base


class Session(Base):
    """Conversation session model."""
    __tablename__ = "sessions"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    title = Column(String(255))
    description = Column(Text)
    status = Column(String(50), default='active', index=True)
    context = Column(JSONB, default={})
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    ended_at = Column(DateTime)
    metadata_ = Column('metadata', JSONB, default={})

    # Relationships
    messages = relationship("Message", back_populates="session", cascade="all, delete-orphan", lazy="selectin")
    tasks = relationship("Task", back_populates="session", cascade="all, delete-orphan", lazy="selectin")


class Message(Base):
    """Chat message model."""
    __tablename__ = "messages"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey('sessions.id', ondelete='CASCADE'), nullable=False)
    role = Column(String(50), nullable=False)  # 'user', 'assistant', 'system', 'tool'
    content = Column(Text, nullable=False)
    content_type = Column(String(50), default='text')  # 'text', 'image', 'file', 'code'
    metadata_ = Column('metadata', JSONB, default={})
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    parent_message_id = Column(UUID(as_uuid=True), ForeignKey('messages.id'))
    tool_call_id = Column(String(255))
    tool_name = Column(String(255))

    # Relationships
    session = relationship("Session", back_populates="messages")


class Task(Base):
    """Task model for agent work items."""
    __tablename__ = "tasks"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey('sessions.id', ondelete='CASCADE'))
    parent_task_id = Column(UUID(as_uuid=True), ForeignKey('tasks.id'))
    title = Column(String(255), nullable=False)
    description = Column(Text)
    status = Column(String(50), default='pending', index=True)
    priority = Column(Integer, default=0)
    progress = Column(Float, default=0.0)
    result = Column(JSONB)
    error_message = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    started_at = Column(DateTime)
    completed_at = Column(DateTime)
    metadata_ = Column('metadata', JSONB, default={})

    # Relationships
    session = relationship("Session", back_populates="tasks")
    subtasks = relationship("Task", backref="parent_task", remote_side=[id])


class File(Base):
    """File storage model."""
    __tablename__ = "files"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey('sessions.id', ondelete='SET NULL'))
    filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    content_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False)
    storage_path = Column(Text, nullable=False)
    checksum = Column(String(64))
    is_encrypted = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    metadata_ = Column('metadata', JSONB, default={})
