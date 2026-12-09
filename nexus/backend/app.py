"""NEXUS Backend — FastAPI application factory."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from nexus.backend.routes import engines as engines_router
from nexus.backend.routes import jobs as jobs_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail-fast: validate config (raises ValidationError if NEXUS_AUTH_TOKEN missing)
    from nexus.backend.config import get_settings
    s = get_settings()
    logger.info("NEXUS backend starting on port %d", s.nexus_port)
    logger.info("LEONIDAS base URL: %s", s.leonidas_base_url)
    yield
    logger.info("NEXUS backend shutting down.")


def create_app() -> FastAPI:
    app = FastAPI(
        title="NEXUS Backend",
        description="Central orchestration layer for LEONIDAS production engine.",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:7700", "http://localhost:7700"],
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.include_router(engines_router.router)
    app.include_router(jobs_router.router)

    @app.get("/", include_in_schema=False)
    async def root():
        return {"service": "NEXUS Backend", "version": "0.1.0", "status": "ok"}

    @app.get("/health", tags=["system"])
    async def health():
        from nexus.backend.registry.engines import get_registry
        return {
            "status": "ok",
            "engines_registered": len(get_registry().list_all()),
        }

    return app


app = create_app()
