"""Session management endpoints."""
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query

from app.schemas import (
    SessionCreate, SessionUpdate, SessionResponse,
    ChatRequest, ChatResponse, MessageCreate, MessageResponse
)
from app.services import SessionService, LLMService
from app.api.deps import get_session_service, get_llm_service, get_current_user_id
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("", response_model=SessionResponse, status_code=status.HTTP_201_CREATED)
async def create_session(
    session_data: SessionCreate,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Create a new conversation session."""
    session = await session_service.create_session(user_id, session_data)
    logger.info("Session created", session_id=str(session.id), user_id=str(user_id))
    
    return SessionResponse(
        id=session.id,
        user_id=session.user_id,
        title=session.title,
        description=session.description,
        status=session.status,
        context=session.context,
        created_at=session.created_at,
        updated_at=session.updated_at,
        ended_at=session.ended_at,
        metadata=session.metadata_,
        message_count=0
    )


@router.get("", response_model=List[SessionResponse])
async def list_sessions(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    status: Optional[str] = None,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """List all sessions for the current user."""
    sessions = await session_service.get_sessions(user_id, skip=skip, limit=limit, status=status)
    return [
        SessionResponse(
            id=s.id,
            user_id=s.user_id,
            title=s.title,
            description=s.description,
            status=s.status,
            context=s.context,
            created_at=s.created_at,
            updated_at=s.updated_at,
            ended_at=s.ended_at,
            metadata=s.metadata_,
            message_count=len(s.messages) if s.messages else 0
        )
        for s in sessions
    ]


@router.get("/{session_id}", response_model=SessionResponse)
async def get_session(
    session_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Get a specific session."""
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    return SessionResponse(
        id=session.id,
        user_id=session.user_id,
        title=session.title,
        description=session.description,
        status=session.status,
        context=session.context,
        created_at=session.created_at,
        updated_at=session.updated_at,
        ended_at=session.ended_at,
        metadata=session.metadata_,
        message_count=len(session.messages) if session.messages else 0
    )


@router.put("/{session_id}", response_model=SessionResponse)
async def update_session(
    session_id: UUID,
    session_data: SessionUpdate,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Update a session."""
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    updated_session = await session_service.update_session(session, session_data)
    logger.info("Session updated", session_id=str(session_id))
    
    return SessionResponse(
        id=updated_session.id,
        user_id=updated_session.user_id,
        title=updated_session.title,
        description=updated_session.description,
        status=updated_session.status,
        context=updated_session.context,
        created_at=updated_session.created_at,
        updated_at=updated_session.updated_at,
        ended_at=updated_session.ended_at,
        metadata=updated_session.metadata_,
        message_count=len(updated_session.messages) if updated_session.messages else 0
    )


@router.delete("/{session_id}")
async def delete_session(
    session_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Delete a session."""
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    await session_service.delete_session(session)
    logger.info("Session deleted", session_id=str(session_id))
    
    return {"message": "Session deleted"}


@router.post("/{session_id}/end", response_model=SessionResponse)
async def end_session(
    session_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """End a session."""
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    ended_session = await session_service.end_session(session)
    logger.info("Session ended", session_id=str(session_id))
    
    return SessionResponse(
        id=ended_session.id,
        user_id=ended_session.user_id,
        title=ended_session.title,
        description=ended_session.description,
        status=ended_session.status,
        context=ended_session.context,
        created_at=ended_session.created_at,
        updated_at=ended_session.updated_at,
        ended_at=ended_session.ended_at,
        metadata=ended_session.metadata_,
        message_count=len(ended_session.messages) if ended_session.messages else 0
    )


@router.post("/{session_id}/chat", response_model=ChatResponse)
async def chat(
    session_id: UUID,
    chat_request: ChatRequest,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service),
    llm_service: LLMService = Depends(get_llm_service)
):
    """Send a chat message and get a response."""
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    if session.status == 'ended':
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session has ended"
        )
    
    # Save user message
    user_message = await session_service.create_message(
        session_id,
        MessageCreate(
            role="user",
            content=chat_request.message,
            content_type="text"
        )
    )
    
    # Get conversation history
    history = await session_service.get_conversation_history(session_id)
    
    # Generate response
    try:
        response_content = await llm_service.generate_response(
            message=chat_request.message,
            history=history[:-1],  # Exclude the just-added user message
            context=chat_request.context or session.context
        )
    except Exception as e:
        logger.error("LLM error", error=str(e), session_id=str(session_id))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate response: {str(e)}"
        )
    
    # Save assistant message
    assistant_message = await session_service.create_message(
        session_id,
        MessageCreate(
            role="assistant",
            content=response_content,
            content_type="text"
        )
    )
    
    logger.info("Chat completed", session_id=str(session_id))
    
    return ChatResponse(
        message=MessageResponse(
            id=assistant_message.id,
            session_id=assistant_message.session_id,
            role=assistant_message.role,
            content=assistant_message.content,
            content_type=assistant_message.content_type,
            created_at=assistant_message.created_at,
            metadata=assistant_message.metadata_
        ),
        session_id=session_id,
        tool_calls=[],
        thoughts=[]
    )


@router.get("/{session_id}/messages", response_model=List[MessageResponse])
async def get_session_messages(
    session_id: UUID,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Get all messages for a session."""
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    messages = await session_service.get_messages(session_id, skip=skip, limit=limit)
    return [
        MessageResponse(
            id=m.id,
            session_id=m.session_id,
            role=m.role,
            content=m.content,
            content_type=m.content_type,
            created_at=m.created_at,
            metadata=m.metadata_,
            parent_message_id=m.parent_message_id,
            tool_call_id=m.tool_call_id,
            tool_name=m.tool_name
        )
        for m in messages
    ]
