"""SQLAlchemy models for Execution Manager."""
from datetime import datetime
from sqlalchemy import Column, String, DateTime, ForeignKey, Text, Integer
from sqlalchemy.dialects.postgresql import UUID, JSONB
import uuid
from app.core.database import Base


class Execution(Base):
    """Execution record model."""
    __tablename__ = "executions"
    __table_args__ = {'extend_existing': True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    task_id = Column(UUID(as_uuid=True), ForeignKey('tasks.id', ondelete='CASCADE'))
    tool_id = Column(UUID(as_uuid=True))
    user_id = Column(UUID(as_uuid=True), index=True)
    status = Column(String(50), default='pending', index=True)
    input_params = Column(JSONB, nullable=False)
    output_result = Column(JSONB)
    error_message = Column(Text)
    error_traceback = Column(Text)
    started_at = Column(DateTime)
    completed_at = Column(DateTime)
    execution_time_ms = Column(Integer)
    resource_usage = Column(JSONB)
    sandbox_id = Column(String(255))
    created_at = Column(DateTime, default=datetime.utcnow)
    metadata_ = Column('metadata', JSONB, default={})
