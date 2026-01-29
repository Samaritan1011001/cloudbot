"""WebSocket endpoints for real-time communication."""
import json
from typing import Dict, Set
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, Query
import redis.asyncio as redis

from app.core.config import settings
from app.core.logging import get_logger
from app.services import SessionService, LLMService
from app.schemas import MessageCreate, MessageResponse

router = APIRouter()
logger = get_logger(__name__)


class ConnectionManager:
    """Manages WebSocket connections."""

    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, session_id: str):
        """Accept and store a WebSocket connection."""
        await websocket.accept()
        if session_id not in self.active_connections:
            self.active_connections[session_id] = set()
        self.active_connections[session_id].add(websocket)
        logger.info("WebSocket connected", session_id=session_id)

    def disconnect(self, websocket: WebSocket, session_id: str):
        """Remove a WebSocket connection."""
        if session_id in self.active_connections:
            self.active_connections[session_id].discard(websocket)
            if not self.active_connections[session_id]:
                del self.active_connections[session_id]
        logger.info("WebSocket disconnected", session_id=session_id)

    async def send_message(self, message: dict, session_id: str):
        """Send a message to all connections in a session."""
        if session_id in self.active_connections:
            disconnected = []
            for websocket in self.active_connections[session_id]:
                try:
                    await websocket.send_json(message)
                except Exception:
                    disconnected.append(websocket)
            
            for ws in disconnected:
                self.active_connections[session_id].discard(ws)

    async def broadcast(self, message: dict):
        """Broadcast a message to all connections."""
        for session_id in self.active_connections:
            await self.send_message(message, session_id)


manager = ConnectionManager()


async def verify_ws_token(token: str) -> dict:
    """Verify WebSocket authentication token."""
    import httpx
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{settings.AUTH_SERVICE_URL}/api/v1/users/me",
                headers={"Authorization": f"Bearer {token}"},
                timeout=10.0
            )
            if response.status_code == 200:
                return response.json()
    except Exception as e:
        logger.error("Token verification failed", error=str(e))
    return None


@router.websocket("/chat/{session_id}")
async def websocket_chat(
    websocket: WebSocket,
    session_id: str,
    token: str = Query(...)
):
    """WebSocket endpoint for real-time chat."""
    # Verify token
    user_data = await verify_ws_token(token)
    if not user_data:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    user_id = UUID(user_data["id"])
    
    # Connect to the session
    await manager.connect(websocket, session_id)
    
    # Create services (we need to manage DB session manually here)
    from app.core.database import AsyncSessionLocal
    
    try:
        async with AsyncSessionLocal() as db:
            session_service = SessionService(db)
            llm_service = LLMService()
            
            # Verify session belongs to user
            session = await session_service.get_session(UUID(session_id), user_id)
            if not session:
                await websocket.send_json({
                    "type": "error",
                    "message": "Session not found"
                })
                return
            
            await websocket.send_json({
                "type": "connected",
                "session_id": session_id
            })
            
            while True:
                # Receive message
                data = await websocket.receive_text()
                message_data = json.loads(data)
                
                if message_data.get("type") == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue
                
                if message_data.get("type") == "message":
                    content = message_data.get("content", "")
                    
                    # Save user message
                    user_message = await session_service.create_message(
                        UUID(session_id),
                        MessageCreate(
                            role="user",
                            content=content,
                            content_type="text"
                        )
                    )
                    await db.commit()
                    
                    # Send user message confirmation
                    await manager.send_message({
                        "type": "message",
                        "role": "user",
                        "content": content,
                        "message_id": str(user_message.id),
                        "created_at": user_message.created_at.isoformat()
                    }, session_id)
                    
                    # Get conversation history
                    history = await session_service.get_conversation_history(UUID(session_id))
                    
                    # Stream response
                    await manager.send_message({
                        "type": "typing",
                        "status": "start"
                    }, session_id)
                    
                    full_response = ""
                    try:
                        async for chunk in llm_service.generate_stream(
                            message=content,
                            history=history[:-1],
                            context=session.context
                        ):
                            full_response += chunk
                            await manager.send_message({
                                "type": "chunk",
                                "content": chunk
                            }, session_id)
                    except Exception as e:
                        logger.error("LLM streaming error", error=str(e))
                        await manager.send_message({
                            "type": "error",
                            "message": f"Error generating response: {str(e)}"
                        }, session_id)
                        continue
                    
                    # Save assistant message
                    assistant_message = await session_service.create_message(
                        UUID(session_id),
                        MessageCreate(
                            role="assistant",
                            content=full_response,
                            content_type="text"
                        )
                    )
                    await db.commit()
                    
                    # Send completion
                    await manager.send_message({
                        "type": "typing",
                        "status": "end"
                    }, session_id)
                    
                    await manager.send_message({
                        "type": "message_complete",
                        "role": "assistant",
                        "content": full_response,
                        "message_id": str(assistant_message.id),
                        "created_at": assistant_message.created_at.isoformat()
                    }, session_id)
                    
    except WebSocketDisconnect:
        manager.disconnect(websocket, session_id)
    except Exception as e:
        logger.error("WebSocket error", error=str(e), session_id=session_id)
        manager.disconnect(websocket, session_id)


@router.websocket("/events")
async def websocket_events(
    websocket: WebSocket,
    token: str = Query(...)
):
    """WebSocket endpoint for receiving system events."""
    # Verify token
    user_data = await verify_ws_token(token)
    if not user_data:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    user_id = user_data["id"]
    
    await websocket.accept()
    
    # Subscribe to Redis pub/sub for user events
    try:
        r = redis.from_url(settings.REDIS_URL)
        pubsub = r.pubsub()
        await pubsub.subscribe(f"user:{user_id}:events")
        
        await websocket.send_json({
            "type": "connected",
            "message": "Subscribed to events"
        })
        
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
            if message:
                await websocket.send_json({
                    "type": "event",
                    "data": json.loads(message["data"])
                })
            
            # Check for incoming messages (for ping/pong)
            try:
                data = await websocket.receive_text()
                message_data = json.loads(data)
                if message_data.get("type") == "ping":
                    await websocket.send_json({"type": "pong"})
            except Exception:
                pass
                
    except WebSocketDisconnect:
        logger.info("Events WebSocket disconnected", user_id=user_id)
    except Exception as e:
        logger.error("Events WebSocket error", error=str(e))
    finally:
        if 'pubsub' in locals():
            await pubsub.unsubscribe(f"user:{user_id}:events")
            await r.close()
