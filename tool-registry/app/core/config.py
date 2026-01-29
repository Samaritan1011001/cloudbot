"""Configuration settings for Tool Registry."""
from typing import List, Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://moltworker:moltworker_secret@localhost:5432/moltworker"
    REDIS_URL: str = "redis://localhost:6379/2"
    AUTH_SERVICE_URL: str = "http://localhost:8001"
    ENCRYPTION_KEY: str = "your-32-byte-encryption-key-here"
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:8080"]
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
