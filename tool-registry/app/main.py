"""Tool Registry - Main Application Entry Point"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import make_asgi_app

from app.api import tools, credentials, health
from app.core.config import settings
from app.core.database import init_db
from app.core.logging import setup_logging


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler."""
    setup_logging()
    await init_db()
    yield


app = FastAPI(
    title="MoltWorker Tool Registry",
    description="Tool Registration and Discovery Service for MoltWorker Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

app.include_router(health.router, tags=["Health"])
app.include_router(tools.router, prefix="/api/v1/tools", tags=["Tools"])
app.include_router(credentials.router, prefix="/api/v1/credentials", tags=["Credentials"])


@app.get("/")
async def root():
    return {
        "service": "MoltWorker Tool Registry",
        "version": "1.0.0",
        "status": "running"
    }
