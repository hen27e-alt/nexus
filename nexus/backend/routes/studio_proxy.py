"""Same-origin Studio API facade.

The Studio UI talks only to NEXUS (port 7700). NEXUS forwards these
compatibility routes to LEONIDAS (port 8700) using its server-side Bearer token.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasUnavailableError,
    get_leonidas_client,
)
from nexus.backend.config import get_settings

router = APIRouter(tags=["studio-proxy"])
_bearer = HTTPBearer(auto_error=True)


def _verify_token(creds: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    if creds.credentials != get_settings().nexus_auth_token:
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


def _translate(exc: Exception) -> None:
    if isinstance(exc, LeonidasUnavailableError):
        raise HTTPException(status_code=503, detail="LEONIDAS is unavailable.") from exc
    if isinstance(exc, LeonidasAuthError):
        raise HTTPException(status_code=502, detail="NEXUS could not authenticate with LEONIDAS.") from exc
    raise exc


class SubmitJobRequest(BaseModel):
    url: str
    channel: str
    media_type: str = "music"
    async_mode: bool = Field(True, alias="async")
    model_config = {"populate_by_name": True}


class CaptionRequest(BaseModel):
    caption: str


class RejectRequest(BaseModel):
    reason: str = ""


@router.get("/jobs")
async def list_jobs(
    channel: str | None = Query(None),
    status: str | None = Query(None),
    limit: int = Query(20, ge=1, le=200),
):
    async with get_leonidas_client() as client:
        try:
            return await client.list_jobs(channel=channel, status=status, limit=limit)
        except (LeonidasUnavailableError, LeonidasAuthError) as exc:
            _translate(exc)


@router.get("/jobs/{item_id}")
async def get_job(item_id: str):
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


@router.post("/api/v1/discovery/search")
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
