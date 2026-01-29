"""Session service for database operations."""
from datetime import datetime, timezone
from typing import Optional, List
from uuid import UUID

from sqlalchemy import select, and_, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Session, Message, Task
from app.schemas import SessionCreate, SessionUpdate, MessageCreate, TaskCreate, TaskUpdate


class SessionService:
    """Service for session-related database operations."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # Session operations
    async def create_session(self, user_id: UUID, session_data: SessionCreate) -> Session:
        """Create a new session."""
        session = Session(
            user_id=user_id,
            title=session_data.title or f"Session {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}",
            description=session_data.description,
            context=session_data.context or {},
            metadata_=session_data.metadata or {}
        )
        self.db.add(session)
        await self.db.flush()
        await self.db.refresh(session)
        return session

    async def get_session(self, session_id: UUID, user_id: UUID) -> Optional[Session]:
        """Get a session by ID."""
        result = await self.db.execute(
            select(Session)
            .options(selectinload(Session.messages))
            .where(and_(Session.id == session_id, Session.user_id == user_id))
        )
        return result.scalar_one_or_none()

    async def get_sessions(
        self,
        user_id: UUID,
        skip: int = 0,
        limit: int = 50,
        status: Optional[str] = None
    ) -> List[Session]:
        """Get all sessions for a user."""
        query = select(Session).where(Session.user_id == user_id)
        if status:
            query = query.where(Session.status == status)
        query = query.order_by(Session.updated_at.desc()).offset(skip).limit(limit)
        result = await self.db.execute(query)
        return result.scalars().all()

    async def update_session(self, session: Session, session_data: SessionUpdate) -> Session:
        """Update a session."""
        update_data = session_data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            if field == 'metadata':
                setattr(session, 'metadata_', value)
            else:
                setattr(session, field, value)
        await self.db.flush()
        await self.db.refresh(session)
        return session

    async def delete_session(self, session: Session) -> None:
        """Delete a session."""
        await self.db.delete(session)
        await self.db.flush()

    async def end_session(self, session: Session) -> Session:
        """End a session."""
        session.status = 'ended'
        session.ended_at = datetime.now(timezone.utc)
        await self.db.flush()
        await self.db.refresh(session)
        return session

    # Message operations
    async def create_message(self, session_id: UUID, message_data: MessageCreate) -> Message:
        """Create a new message."""
        message = Message(
            session_id=session_id,
            role=message_data.role,
            content=message_data.content,
            content_type=message_data.content_type,
            metadata_=message_data.metadata or {},
            parent_message_id=message_data.parent_message_id,
            tool_call_id=message_data.tool_call_id,
            tool_name=message_data.tool_name
        )
        self.db.add(message)
        await self.db.flush()
        await self.db.refresh(message)
        return message

    async def get_messages(
        self,
        session_id: UUID,
        skip: int = 0,
        limit: int = 100
    ) -> List[Message]:
        """Get all messages for a session."""
        result = await self.db.execute(
            select(Message)
            .where(Message.session_id == session_id)
            .order_by(Message.created_at)
            .offset(skip)
            .limit(limit)
        )
        return result.scalars().all()

    async def get_conversation_history(
        self,
        session_id: UUID,
        limit: int = 50
    ) -> List[dict]:
        """Get conversation history in LLM format."""
        messages = await self.get_messages(session_id, limit=limit)
        history = []
        for msg in messages:
            history.append({
                "role": msg.role,
                "content": msg.content
            })
        return history

    # Task operations
    async def create_task(self, task_data: TaskCreate) -> Task:
        """Create a new task."""
        task = Task(
            session_id=task_data.session_id,
            parent_task_id=task_data.parent_task_id,
            title=task_data.title,
            description=task_data.description,
            priority=task_data.priority,
            metadata_=task_data.metadata or {}
        )
        self.db.add(task)
        await self.db.flush()
        await self.db.refresh(task)
        return task

    async def get_task(self, task_id: UUID) -> Optional[Task]:
        """Get a task by ID."""
        result = await self.db.execute(
            select(Task).where(Task.id == task_id)
        )
        return result.scalar_one_or_none()

    async def get_tasks(
        self,
        session_id: Optional[UUID] = None,
        status: Optional[str] = None,
        skip: int = 0,
        limit: int = 100
    ) -> List[Task]:
        """Get tasks with optional filters."""
        query = select(Task)
        if session_id:
            query = query.where(Task.session_id == session_id)
        if status:
            query = query.where(Task.status == status)
        query = query.order_by(Task.created_at.desc()).offset(skip).limit(limit)
        result = await self.db.execute(query)
        return result.scalars().all()

    async def update_task(self, task: Task, task_data: TaskUpdate) -> Task:
        """Update a task."""
        update_data = task_data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            if field == 'metadata':
                setattr(task, 'metadata_', value)
            else:
                setattr(task, field, value)
        
        # Update status timestamps
        if task_data.status == 'running' and not task.started_at:
            task.started_at = datetime.now(timezone.utc)
        elif task_data.status in ['completed', 'failed', 'cancelled']:
            task.completed_at = datetime.now(timezone.utc)
        
        await self.db.flush()
        await self.db.refresh(task)
        return task

    async def delete_task(self, task: Task) -> None:
        """Delete a task."""
        await self.db.delete(task)
        await self.db.flush()
