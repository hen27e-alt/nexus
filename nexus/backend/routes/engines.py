"""
NEXUS Backend — engine proxy routes.

All routes here are read-only proxies to LEONIDAS (or future engines).
Job submission lives in routes/jobs.py with its own security annotations.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Path, Query

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasUnavailableError,
    get_leonidas_client,
)
from nexus.backend.registry.engines import get_registry
from nexus.backend.clients.zula import (
    ZulaAuthError,
    ZulaUnavailableError,
    ZulaRequestError,
    get_zula_client,
)

router = APIRouter(prefix="/engines", tags=["engines"])
logger = logging.getLogger(__name__)


def _engine_or_404(engine_id: str):
    reg = get_registry().get(engine_id)
    if reg is None:
        raise HTTPException(status_code=404, detail=f"Engine '{engine_id}' not registered.")
    return reg


# ── Registry ─────────────────────────────────────────────────────────────────

@router.get("")
async def list_engines():
    """List all registered production engines."""
    return {"engines": get_registry().list_all()}


@router.get("/{engine_id}")
async def get_engine(engine_id: str = Path(...)):
    """Get registration details for one engine."""
    return _engine_or_404(engine_id).to_dict()


# ── Health & diagnostics ─────────────────────────────────────────────────────

@router.get("/{engine_id}/health")
async def engine_health(engine_id: str = Path(...)):
    """Proxy GET /health from the target engine."""
    _engine_or_404(engine_id)
    if engine_id == "zula":
        async with get_zula_client() as client:
            try:
                result = await client.health()
                get_registry().update_health(engine_id, result.get("status") == "ok", last_health=result)
                return result
            except ZulaUnavailableError as exc:
                get_registry().update_health(engine_id, False, reachable=False)
                raise HTTPException(status_code=503, detail=str(exc)) from exc
            except ZulaAuthError as exc:
                get_registry().update_health(engine_id, False, reachable=True)
                raise HTTPException(status_code=502, detail=str(exc)) from exc
            except ZulaRequestError as exc:
                get_registry().update_health(engine_id, False, reachable=True)
                raise HTTPException(status_code=502, detail=str(exc)) from exc
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    async with get_leonidas_client() as client:
        try:
            result = await client.health()
            get_registry().update_health(engine_id, result.get("status") == "healthy")
            return result
        except LeonidasUnavailableError as exc:
            get_registry().update_health(engine_id, False)
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{engine_id}/diagnostics")
async def engine_diagnostics(engine_id: str = Path(...)):
    """Proxy GET /diagnostics from the target engine."""
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    async with get_leonidas_client() as client:
        try:
            return await client.diagnostics()
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{engine_id}/capabilities")
async def engine_capabilities(engine_id: str = Path(...)):
    """Proxy GET /capabilities from the target engine."""
    _engine_or_404(engine_id)
    if engine_id == "zula":
        async with get_zula_client() as client:
            try:
                result = await client.capabilities()
                declared = result.get("capabilities", [])
                if isinstance(declared, list):
                    ids = [item.get("id") for item in declared if isinstance(item, dict) and isinstance(item.get("id"), str)]
                    get_registry().update_capabilities(engine_id, ids)
                return result
            except ZulaUnavailableError as exc:
                raise HTTPException(status_code=503, detail=str(exc)) from exc
            except ZulaAuthError as exc:
                raise HTTPException(status_code=502, detail=str(exc)) from exc
            except ZulaRequestError as exc:
                raise HTTPException(status_code=502, detail=str(exc)) from exc
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    async with get_leonidas_client() as client:
        try:
            result = await client.capabilities()
            if caps := result.get("capabilities"):
                get_registry().update_capabilities(engine_id, caps)
            return result
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{engine_id}/status")
async def engine_status(engine_id: str = Path(...)):
    """Proxy GET /status from the target engine."""
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    async with get_leonidas_client() as client:
        try:
            return await client.production_status()
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
