"""Message endpoints."""
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query

from app.schemas import MessageCreate, MessageResponse
from app.services import SessionService
from app.api.deps import get_session_service, get_current_user_id
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def create_message(
    message_data: MessageCreate,
    session_id: UUID = Query(...),
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Create a new message in a session."""
    # Verify session belongs to user
    session = await session_service.get_session(session_id, user_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    message = await session_service.create_message(session_id, message_data)
    logger.info("Message created", message_id=str(message.id), session_id=str(session_id))
    
    return MessageResponse(
        id=message.id,
        session_id=message.session_id,
        role=message.role,
        content=message.content,
        content_type=message.content_type,
        created_at=message.created_at,
        metadata=message.metadata_,
        parent_message_id=message.parent_message_id,
        tool_call_id=message.tool_call_id,
        tool_name=message.tool_name
    )
