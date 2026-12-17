"""NEXUS Backend — FastAPI application factory."""

from __future__ import annotations

import asyncio
import logging
import os
import pathlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from nexus.backend.routes import audio as audio_router
from nexus.backend.routes import engines as engines_router
from nexus.backend.routes import home_security as home_security_router
from nexus.backend.routes import jobs as jobs_router
from nexus.backend.routes import orchestration as orchestration_router
from nexus.backend.routes import platform_proxy as platform_proxy_router
from nexus.backend.routes import studio_proxy as studio_proxy_router

logger = logging.getLogger(__name__)

_PROBE_INTERVAL_SECS = 60

# NEXUS owns its control-center UI; an explicit override remains available.
_DEFAULT_STUDIO_PATH = pathlib.Path(__file__).resolve().parent / "static" / "studio.html"
_STUDIO_PATH = pathlib.Path(
    os.environ.get("NEXUS_STUDIO_PATH", str(_DEFAULT_STUDIO_PATH))
).expanduser().resolve()


async def _alpha_probe_loop() -> None:
    """Background task: probe ALPHA every 60 s and update registry."""
    from nexus.backend.clients.alpha import AlphaUnavailableError, get_alpha_client
    from nexus.backend.registry.engines import get_registry

    await asyncio.sleep(3)

    while True:
        try:
            async with get_alpha_client() as client:
                result = await client.health()
                get_registry().update_health(
                    "alpha",
                    healthy=result.get("status") == "ok",
                    reachable=True,
                    last_health=result,
                )
                logger.debug("ALPHA probe: %s", result.get("status"))
        except AlphaUnavailableError:
            get_registry().update_health("alpha", healthy=False, reachable=False)
            logger.info("ALPHA unreachable (probe)")
        except Exception as exc:
            logger.debug("ALPHA probe error: %s", exc)

        await asyncio.sleep(_PROBE_INTERVAL_SECS)


async def _health_probe_loop() -> None:
    """Background task: probe LEONIDAS every 60 s and update registry."""
    from nexus.backend.clients.leonidas import (
        LeonidasAuthError,
        LeonidasUnavailableError,
        get_leonidas_client,
    )
    from nexus.backend.registry.engines import get_registry

    # Initial probe immediately on startup
    await asyncio.sleep(2)

    while True:
        try:
            async with get_leonidas_client() as client:
                result = await client.health()
                # "down" = degraded (e.g. Redis offline) but engine IS reachable
                # "healthy" = all components OK; both mean ONLINE
                degraded = result.get("status") == "down"
                get_registry().update_health(
                    "leonidas",
                    healthy=not degraded,
                    reachable=True,
                    last_health=result,
                )
                logger.debug("LEONIDAS probe: %s", result.get("status"))
        except LeonidasUnavailableError:
            get_registry().update_health("leonidas", healthy=False, reachable=False)
            logger.info("LEONIDAS unreachable (probe)")
        except LeonidasAuthError:
            get_registry().update_health("leonidas", healthy=False, reachable=True)
            logger.warning("LEONIDAS auth error on probe")
        except Exception as exc:
            logger.debug("Probe error: %s", exc)

        await asyncio.sleep(_PROBE_INTERVAL_SECS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    from nexus.backend.config import get_settings
    s = get_settings()
    logger.info("NEXUS backend starting on port %d", s.nexus_port)
    logger.info("LEONIDAS base URL: %s", s.leonidas_base_url)

    task_leonidas = asyncio.create_task(_health_probe_loop())
    task_alpha = asyncio.create_task(_alpha_probe_loop())
    yield
    task_leonidas.cancel()
    task_alpha.cancel()
    logger.info("NEXUS backend shutting down.")


def create_app() -> FastAPI:
    app = FastAPI(
        title="NEXUS Backend",
        description="Central orchestration layer for independent production platforms.",
        version="0.2.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            # Local development
            "http://127.0.0.1:7700", "http://localhost:7700",
            "http://127.0.0.1:8700", "http://localhost:8700",
            "http://127.0.0.1:3000", "http://localhost:3000",
            # Firebase hosted Studio
            "https://leonidas-studio-755ef.web.app",
            "https://leonidas-studio-755ef.firebaseapp.com",
        ],
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        allow_credentials=True,
    )

    app.include_router(engines_router.router)
    app.include_router(audio_router.router)
    app.include_router(jobs_router.router)
    app.include_router(orchestration_router.router)
    app.include_router(home_security_router.router)
    app.include_router(platform_proxy_router.router)

    # ── Studio UI served from NEXUS at /studio ───────────────────────────────
    if _STUDIO_PATH.exists():
        @app.get("/studio", include_in_schema=False)
        async def studio():
            return FileResponse(str(_STUDIO_PATH), media_type="text/html")

    @app.get("/", include_in_schema=False)
    async def root():
        return {"service": "NEXUS Backend", "version": "0.2.0", "status": "ok"}

    @app.get("/health", tags=["system"])
    async def health():
        from nexus.backend.registry.engines import get_registry
        reg = get_registry()
        engines = reg.list_all()
        return {
            "status": "ok",
            "engines_registered": len(engines),
            "engines": engines,
        }

    # Studio-native proxy: registered AFTER /health so NEXUS /health takes priority
    app.include_router(studio_proxy_router.router)

    return app


app = create_app()
