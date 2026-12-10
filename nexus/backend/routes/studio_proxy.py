"""
NEXUS Studio Proxy — transparent pass-through for the LEONIDAS Studio UI.

The Studio HTML calls paths like /health, /jobs, /jobs/{id}/caption
directly (it doesn't know about /engines/leonidas/... prefix).
This router accepts those Studio-native paths and proxies them to LEONIDAS,
so the Studio UI on port 7700 works identically to pointing at port 8700.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasUnavailableError,
    get_leonidas_client,
)
from nexus.backend.config import get_settings

router = APIRouter(tags=["studio-proxy"])
logger = logging.getLogger(__name__)

_bearer = HTTPBearer(auto_error=True)


def _verify_token(creds: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    expected = get_settings().nexus_auth_token
    if creds.credentials != expected:
        raise HTTPException(status_code=401, detail="Invalid token.")


def _leonidas_error(exc: Exception) -> HTTPException:
    if isinstance(exc, LeonidasUnavailableError):
        return HTTPException(status_code=503, detail="LEONIDAS unavailable.")
    return HTTPException(status_code=502, detail="LEONIDAS auth error.")


# ── Health (Studio-native path) ───────────────────────────────────────────────

@router.get("/health", dependencies=[Depends(_verify_token)])
async def health_proxy():
    """Proxy /health → LEONIDAS /health (Studio-native path)."""
    async with get_leonidas_client() as client:
        try:
            return await client.health()
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


# ── Jobs (Studio-native paths) ────────────────────────────────────────────────

@router.get("/jobs", dependencies=[Depends(_verify_token)])
async def list_jobs_proxy(
    channel: str | None = Query(None),
    status: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
):
    async with get_leonidas_client() as client:
        try:
            return await client.list_jobs(channel=channel, status=status, limit=limit)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.get("/jobs/{item_id}", dependencies=[Depends(_verify_token)])
async def get_job_proxy(item_id: str = Path(...)):
    async with get_leonidas_client() as client:
        try:
            return await client.get_job(item_id)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.post("/jobs", status_code=202, dependencies=[Depends(_verify_token)])
async def submit_job_proxy(request: Request):
    body = await request.json()
    async with get_leonidas_client() as client:
        try:
            return await client.submit_job(
                url=body["url"],
                channel=body["channel"],
                media_type=body.get("media_type", "music"),
                async_mode=body.get("async", True),
            )
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.patch("/jobs/{item_id}/caption", dependencies=[Depends(_verify_token)])
async def caption_proxy(request: Request, item_id: str = Path(...)):
    body = await request.json()
    async with get_leonidas_client() as client:
        try:
            return await client.update_caption(item_id, body["caption"])
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.post("/jobs/{item_id}/approve", dependencies=[Depends(_verify_token)])
async def approve_proxy(item_id: str = Path(...)):
    async with get_leonidas_client() as client:
        try:
            return await client.approve_job(item_id)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.post("/jobs/{item_id}/reject", dependencies=[Depends(_verify_token)])
async def reject_proxy(request: Request, item_id: str = Path(...)):
    body = await request.json()
    async with get_leonidas_client() as client:
        try:
            return await client.reject_job(item_id, body.get("reason", ""))
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.post("/jobs/{item_id}/rerender", status_code=202, dependencies=[Depends(_verify_token)])
async def rerender_proxy(item_id: str = Path(...)):
    async with get_leonidas_client() as client:
        try:
            return await client.rerender_job(item_id)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


# ── Discovery (Studio-native paths) ───────────────────────────────────────────

@router.post("/api/v1/discovery/search", dependencies=[Depends(_verify_token)])
async def discovery_search_proxy(request: Request):
    body = await request.json()
    async with get_leonidas_client() as client:
        try:
            return await client.discovery_search(body)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.post("/api/v1/discovery/import", status_code=202, dependencies=[Depends(_verify_token)])
async def discovery_import_proxy(request: Request):
    body = await request.json()
    async with get_leonidas_client() as client:
        try:
            return await client.discovery_import(body)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc


@router.delete("/api/v1/discovery/cache", dependencies=[Depends(_verify_token)])
async def discovery_cache_flush_proxy():
    """Flush LEONIDAS discovery cache via NEXUS proxy."""
    async with get_leonidas_client() as client:
        try:
            return await client._proxy_delete("/api/v1/discovery/cache")
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            raise _leonidas_error(exc) from exc
