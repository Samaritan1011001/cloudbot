"""Dependencies for FastAPI endpoints."""
from typing import Optional
from uuid import UUID

from fastapi import Depends, HTTPException, status, Header
from sqlalchemy.ext.asyncio import AsyncSession
import httpx

from app.core.database import get_db
from app.core.config import settings
from app.services import SessionService, LLMService


async def get_session_service(db: AsyncSession = Depends(get_db)) -> SessionService:
    """Get session service instance."""
    return SessionService(db)


async def get_llm_service() -> LLMService:
    """Get LLM service instance."""
    return LLMService()


async def verify_token(authorization: Optional[str] = Header(None)) -> dict:
    """Verify the JWT token with auth service."""
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header required"
        )
    
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization header format"
        )
    
    token = authorization[7:]
    
    # Verify token with auth service
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{settings.AUTH_SERVICE_URL}/api/v1/users/me",
                headers={"Authorization": f"Bearer {token}"},
                timeout=10.0
            )
            
            if response.status_code == 200:
                return response.json()
            else:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired token"
                )
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service unavailable"
        )


async def get_current_user_id(user_data: dict = Depends(verify_token)) -> UUID:
    """Get the current user ID from the verified token."""
    return UUID(user_data["id"])
