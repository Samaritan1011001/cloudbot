"""Configuration settings for Execution Manager."""
from typing import List, Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://moltworker:moltworker_secret@localhost:5432/moltworker"
    REDIS_URL: str = "redis://localhost:6379/3"
    AUTH_SERVICE_URL: str = "http://localhost:8001"
    TOOL_REGISTRY_URL: str = "http://localhost:8003"
    DOCKER_HOST: str = "unix:///var/run/docker.sock"
    SANDBOX_NETWORK: str = "moltworker-sandbox"
    MAX_CONCURRENT_EXECUTIONS: int = 10
    EXECUTION_TIMEOUT: int = 300
    MEMORY_LIMIT: str = "512m"
    CPU_LIMIT: float = 1.0
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:8080"]
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"
    DATA_DIR: str = "/app/data"
    CELERY_BROKER_URL: str = "redis://localhost:6379/4"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/5"

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
