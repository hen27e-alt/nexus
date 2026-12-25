"""NEXUS Backend — FastAPI application factory."""

from __future__ import annotations

import asyncio
import logging
import os
import pathlib
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from nexus.backend.routes import crm as crm_router
from nexus.backend.routes import engine_proxy as engine_proxy_router
from nexus.backend.routes import engines as engines_router
from nexus.backend.routes import home_security as home_security_router
from nexus.backend.routes import jobs as jobs_router
from nexus.backend.routes import orchestration as orchestration_router
from nexus.backend.routes import orchestration_jobs as orchestration_jobs_router
from nexus.backend.routes import platform_proxy as platform_proxy_router
from nexus.backend.routes import studio_proxy as studio_proxy_router

logger = logging.getLogger(__name__)

_PROBE_INTERVAL_SECS = 60

# NEXUS owns its control-center UI; an explicit override remains available.
_DEFAULT_STUDIO_PATH = pathlib.Path(__file__).resolve().parent / "static" / "studio.html"
_STUDIO_PATH = pathlib.Path(
    os.environ.get("NEXUS_STUDIO_PATH", str(_DEFAULT_STUDIO_PATH))
).expanduser().resolve()


async def _probe_leonidas(registry) -> None:
    from nexus.backend.clients.leonidas import (
        LeonidasAuthError, LeonidasUnavailableError, get_leonidas_client,
    )
    try:
        async with get_leonidas_client() as client:
            result = await client.health()
            degraded = result.get("status") == "down"
            registry.update_health("leonidas", healthy=not degraded, reachable=True, last_health=result)
            logger.debug("LEONIDAS probe: %s", result.get("status"))
    except LeonidasUnavailableError:
        registry.update_health("leonidas", healthy=False, reachable=False)
    except LeonidasAuthError:
        registry.update_health("leonidas", healthy=False, reachable=True)
        logger.warning("LEONIDAS auth error on probe")
    except Exception as exc:
        logger.debug("LEONIDAS probe error: %s", exc)


async def _probe_alpha(registry) -> None:
    from nexus.backend.clients.alpha import AlphaClient, AlphaError
    try:
        async with AlphaClient.from_settings() as client:
            result = await client.health()
            registry.update_health("alpha", healthy=result.get("status") == "ok", reachable=True, last_health=result)
            logger.debug("ALPHA probe ok")
    except AlphaError:
        registry.update_health("alpha", healthy=False, reachable=False)
    except Exception as exc:
        logger.debug("ALPHA probe error: %s", exc)


async def _probe_zula(registry) -> None:
    from nexus.backend.clients.zula import ZulaClient, ZulaError
    from nexus.backend.config import get_settings
    if not get_settings().zula_base_url:
        return
    try:
        async with ZulaClient.from_settings() as client:
            result = await client.health()
            registry.update_health("zula", healthy=result.get("status") == "ok", reachable=True, last_health=result)
            logger.debug("ZULA probe ok")
    except ZulaError:
        registry.update_health("zula", healthy=False, reachable=False)
    except Exception as exc:
        logger.debug("ZULA probe error: %s", exc)



async def _probe_crm(registry) -> None:
    from nexus.backend.clients.crm import CrmDisabledError, CrmError, get_crm_client
    try:
        async with get_crm_client() as client:
            result = await client.health()
            registry.update_health("crm", healthy=result.get("ok") is True, reachable=True, last_health=result)
            logger.debug("CRM probe ok")
    except CrmDisabledError:
        pass  # CRM not configured — skip silently
    except CrmError:
        registry.update_health("crm", healthy=False, reachable=False)
    except Exception as exc:
        logger.debug("CRM probe error: %s", exc)

async def _health_probe_loop() -> None:
    """Background task: probe all engines every 60 s and update registry."""
    from nexus.backend.registry.engines import get_registry
    await asyncio.sleep(2)
    while True:
        reg = get_registry()
        await asyncio.gather(
            _probe_leonidas(reg),
            _probe_alpha(reg),
            _probe_zula(reg),
            _probe_crm(reg),
            return_exceptions=True,
        )
        await asyncio.sleep(_PROBE_INTERVAL_SECS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    from nexus.backend.config import get_settings
    from nexus.backend.services.manager import init_manager
    s = get_settings()
    logger.info("NEXUS backend starting on port %d", s.nexus_port)

    manager = init_manager()
    await manager.start_all(s)

    task = asyncio.create_task(_health_probe_loop())
    yield
    task.cancel()
    await manager.stop_all()
    logger.info("NEXUS backend shut down.")


def create_app() -> FastAPI:
    from nexus.backend.config import get_settings as _get_settings
    _settings = _get_settings()

    _prod_origins = [
        "https://leonidas-studio-755ef.web.app",
        "https://leonidas-studio-755ef.firebaseapp.com",
    ]
    _dev_origins = [
        "http://127.0.0.1:7700", "http://localhost:7700",
        "http://127.0.0.1:8700", "http://localhost:8700",
        "http://127.0.0.1:3000", "http://localhost:3000",
        *_prod_origins,
    ]

    app = FastAPI(
        title="NEXUS Backend",
        description="Central orchestration layer for independent production platforms.",
        version="0.2.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=(_dev_origins if _settings.nexus_env == "development" else _prod_origins),
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        allow_credentials=True,
    )

    app.include_router(crm_router.router)
    app.include_router(engines_router.router)
    app.include_router(jobs_router.router)
    app.include_router(orchestration_router.router)
    app.include_router(orchestration_jobs_router.router)
    app.include_router(orchestration_jobs_router.local_router)
    app.include_router(home_security_router.router)
    app.include_router(platform_proxy_router.router)
    # Engine proxy — /leonidas/*, /alpha/*, /zula/* forwarded to managed services
    app.include_router(engine_proxy_router.router)

    # ── Studio UI served from NEXUS at /studio ───────────────────────────────
    _STATIC = pathlib.Path(__file__).resolve().parent / "static"

    if _STUDIO_PATH.exists():
        @app.get("/studio", include_in_schema=False)
        async def studio():
            return FileResponse(str(_STUDIO_PATH), media_type="text/html")

    # ── Engine panel UIs ─────────────────────────────────────────────────────
    _ALPHA_PANEL = _STATIC / "alpha-panel.html"
    if _ALPHA_PANEL.exists():
        @app.get("/alpha-ui", include_in_schema=False)
        async def alpha_ui():
            return FileResponse(str(_ALPHA_PANEL), media_type="text/html")

    @app.get("/", include_in_schema=False)
    async def root():
        return {"service": "NEXUS Backend", "version": "0.2.0", "status": "ok"}

    @app.get("/local-token", include_in_schema=False)
    async def local_token(request: Request):
        """Return the auth token for localhost callers only (auto-login)."""
        import os
        host = request.client.host if request.client else ""
        if host not in ("127.0.0.1", "::1", "localhost"):
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "localhost only"}, status_code=403)
        from nexus.backend.config import get_settings as _gs
        return {"token": os.environ.get("NEXUS_AUTH_TOKEN") or _gs().nexus_auth_token}

    @app.get("/nexus/firebase-config", include_in_schema=False)
    async def firebase_config():
        """Serve Firebase public config to the studio frontend."""
        from nexus.backend.config import get_settings as _gs
        s = _gs()
        if not s.firebase_api_key:
            return {"enabled": False}
        return {
            "enabled": True,
            "apiKey": s.firebase_api_key,
            "authDomain": s.firebase_auth_domain,
            "projectId": s.firebase_project_id,
            "storageBucket": s.firebase_storage_bucket,
            "messagingSenderId": s.firebase_messaging_sender_id,
            "appId": s.firebase_app_id,
        }

    @app.get("/health", tags=["system"])
    async def health():
        from nexus.backend.registry.engines import get_registry
        reg = get_registry()
        engines_list = reg.list_all()
        # Return as dict keyed by engine_id so the studio JS can do eng['leonidas']
        engines_dict = {e["engine_id"]: e for e in engines_list}
        return {
            "status": "ok",
            "engines_registered": len(engines_list),
            "engines": engines_dict,
        }

    # Studio-native proxy: registered AFTER /health so NEXUS /health takes priority
    app.include_router(studio_proxy_router.router)

    return app


app = create_app()


def main() -> None:
    import uvicorn
    from nexus.backend.config import get_settings
    s = get_settings()
    uvicorn.run(
        "nexus.backend.app:app",
        host=s.nexus_host,
        port=s.nexus_port,
        reload=False,
    )
