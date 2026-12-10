"""Authenticated same-origin Studio API facade.

The browser talks only to NEXUS. NEXUS forwards requests to LEONIDAS using
its server-side service credential; browser credentials are never forwarded.
"""
from __future__ import annotations

import logging
import threading
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasUnavailableError,
    get_leonidas_client,
)
from nexus.backend.config import get_settings

logger = logging.getLogger(__name__)
router = APIRouter(tags=["studio-proxy"])
_bearer = HTTPBearer(auto_error=True)

# Per-process abuse guard for costly external discovery calls.
_DISCOVERY_LIMIT = 20
_DISCOVERY_WINDOW_SECONDS = 60
_discovery_hits: dict[str, deque[float]] = defaultdict(deque)
_discovery_lock = threading.Lock()


def _verify_token(creds: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    expected = get_settings().nexus_auth_token
    supplied = creds.credentials
    import hmac
    if not hmac.compare_digest(supplied, expected):
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


def _limit_discovery(request: Request) -> None:
    host = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _discovery_lock:
        hits = _discovery_hits[host]
        while hits and now - hits[0] >= _DISCOVERY_WINDOW_SECONDS:
            hits.popleft()
        if len(hits) >= _DISCOVERY_LIMIT:
            raise HTTPException(
                status_code=429,
                detail="Discovery rate limit exceeded. Try again shortly.",
                headers={"Retry-After": str(_DISCOVERY_WINDOW_SECONDS)},
            )
        hits.append(now)


def _translate(exc: Exception) -> None:
    if isinstance(exc, LeonidasUnavailableError):
        raise HTTPException(status_code=503, detail="LEONIDAS is unavailable.") from exc
    if isinstance(exc, LeonidasAuthError):
        raise HTTPException(status_code=502, detail="NEXUS could not authenticate with LEONIDAS.") from exc
    raise exc


class SubmitJobRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)
    channel: str = Field(min_length=1, max_length=64)
    media_type: str = Field(default="music", min_length=1, max_length=32)
    async_mode: bool = Field(True, alias="async")
    model_config = {"populate_by_name": True}


class CaptionRequest(BaseModel):
    caption: str = Field(max_length=5000)


class RejectRequest(BaseModel):
    reason: str = Field(default="", max_length=2000)


# ── Health ────────────────────────────────────────────────────────────────────

@router.get("/health", dependencies=[Depends(_verify_token)])
async def health_proxy():
    async with get_leonidas_client() as client:
        try:
            return await client.health()
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


# ── Jobs ──────────────────────────────────────────────────────────────────────

@router.get("/jobs", dependencies=[Depends(_verify_token)])
async def list_jobs(
    channel: str | None = Query(None, max_length=64),
    status: str | None = Query(None, max_length=32),
    limit: int = Query(20, ge=1, le=100),
):
    async with get_leonidas_client() as client:
        try:
            return await client.list_jobs(channel=channel, status=status, limit=limit)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.get("/jobs/{item_id}", dependencies=[Depends(_verify_token)])
async def get_job(item_id: str = Path(min_length=1, max_length=128)):
    async with get_leonidas_client() as client:
        try:
            return await client.get_job(item_id)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.post("/jobs", status_code=202, dependencies=[Depends(_verify_token)])
async def submit_job(body: SubmitJobRequest):
    async with get_leonidas_client() as client:
        try:
            return await client.submit_job(body.url, body.channel, body.media_type, body.async_mode)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.patch("/jobs/{item_id}/caption", dependencies=[Depends(_verify_token)])
async def update_caption(item_id: str, body: CaptionRequest):
    async with get_leonidas_client() as client:
        try:
            return await client.update_caption(item_id, body.caption)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.post("/jobs/{item_id}/approve", dependencies=[Depends(_verify_token)])
async def approve_job(item_id: str):
    async with get_leonidas_client() as client:
        try:
            return await client.approve_job(item_id)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.post("/jobs/{item_id}/reject", dependencies=[Depends(_verify_token)])
async def reject_job(item_id: str, body: RejectRequest):
    async with get_leonidas_client() as client:
        try:
            return await client.reject_job(item_id, body.reason)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.post("/jobs/{item_id}/rerender", dependencies=[Depends(_verify_token)])
async def rerender_job(item_id: str):
    async with get_leonidas_client() as client:
        try:
            return await client.rerender_job(item_id)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


# ── Discovery ─────────────────────────────────────────────────────────────────

@router.post(
    "/api/v1/discovery/search",
    dependencies=[Depends(_verify_token), Depends(_limit_discovery)],
)
async def discovery_search(body: dict):
    async with get_leonidas_client() as client:
        try:
            return await client.discovery_search(body)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.post("/api/v1/discovery/import", dependencies=[Depends(_verify_token)])
async def discovery_import(body: dict):
    async with get_leonidas_client() as client:
        try:
            return await client.discovery_import(body)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.delete("/api/v1/discovery/cache", dependencies=[Depends(_verify_token)])
async def discovery_cache_flush():
    async with get_leonidas_client() as client:
        try:
            return await client._proxy_delete("/api/v1/discovery/cache")
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)
