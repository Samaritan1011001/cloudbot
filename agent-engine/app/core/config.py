"""Configuration settings for Agent Engine."""
from typing import List, Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    
    # Database
    DATABASE_URL: str = "postgresql://moltworker:moltworker_secret@localhost:5432/moltworker"
    
    # Redis
    REDIS_URL: str = "redis://localhost:6379/1"
    
    # Service URLs
    AUTH_SERVICE_URL: str = "http://localhost:8001"
    TOOL_REGISTRY_URL: str = "http://localhost:8003"
    EXECUTION_MANAGER_URL: str = "http://localhost:8004"
    
    # LLM Configuration
    LLM_PROVIDER: str = "openai"
    LLM_MODEL: str = "gpt-4"
    OPENAI_API_KEY: Optional[str] = None
    ANTHROPIC_API_KEY: Optional[str] = None
    
    # Conversation settings
    MAX_CONTEXT_TOKENS: int = 8000
    MAX_RESPONSE_TOKENS: int = 4000
    TEMPERATURE: float = 0.7
    
    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:8080"]
    
    # Celery
    CELERY_BROKER_URL: str = "redis://localhost:6379/4"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/5"
    
    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"
    
    # Files
    FILES_DIR: str = "/app/files"
    MAX_FILE_SIZE: int = 104857600  # 100MB
    
    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
