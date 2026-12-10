"""
NEXUS Backend — job routes.

GET endpoints: read-only proxies.
POST /engines/{id}/jobs: destructive — creates a real FFmpeg + yt-dlp job.
  → guarded by NEXUS_AUTH_TOKEN (same token as LEONIDAS uses).
  → annotated as write/destructive in the MCP layer.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasUnavailableError,
    get_leonidas_client,
)
from nexus.backend.config import get_settings
from nexus.backend.registry.engines import get_registry

router = APIRouter(prefix="/engines", tags=["jobs"])
logger = logging.getLogger(__name__)

_bearer = HTTPBearer(auto_error=True)


def _verify_nexus_token(creds: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    """Validate the NEXUS_AUTH_TOKEN on write endpoints."""
    expected = get_settings().nexus_auth_token
    if creds.credentials != expected:
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


def _engine_or_404(engine_id: str):
    reg = get_registry().get(engine_id)
    if reg is None:
        raise HTTPException(status_code=404, detail=f"Engine '{engine_id}' not registered.")
    return reg


# ── Read-only ─────────────────────────────────────────────────────────────────

@router.get("/{engine_id}/jobs")
async def list_jobs(
    engine_id: str = Path(...),
    channel: str | None = Query(None),
    status: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
):
    """List jobs on the target engine (read-only)."""
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    async with get_leonidas_client() as client:
        try:
            return await client.list_jobs(channel=channel, status=status, limit=limit)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{engine_id}/jobs/{item_id}")
async def get_job(engine_id: str = Path(...), item_id: str = Path(...)):
    """Get a single job from the target engine (read-only)."""
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    async with get_leonidas_client() as client:
        try:
            return await client.get_job(item_id)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


# ── Write (destructive) ───────────────────────────────────────────────────────

class SubmitJobRequest(BaseModel):
    url: str = Field(..., description="Media URL to process (YouTube, etc.)")
    channel: str = Field(..., description="Target channel: hebrew_tiktok | english_tiktok | english_instagram")
    media_type: str = Field("music", description="Media type: music | podcast | other")
    async_mode: bool = Field(True, alias="async", description="Run asynchronously")

    model_config = {"populate_by_name": True}


@router.post(
    "/{engine_id}/jobs",
    status_code=202,
    dependencies=[Depends(_verify_nexus_token)],
    summary="Submit production job (WRITE — requires auth)",
)
async def submit_job(
    body: SubmitJobRequest,
    engine_id: str = Path(...),
):
    """
    Submit a new production job to the target engine.

    **WRITE operation** — requires Authorization: Bearer <NEXUS_AUTH_TOKEN>.
    Triggers real yt-dlp download + FFmpeg render on LEONIDAS.
    Annotated as destructive=true in the MCP layer.
    """
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")

    logger.info("Submitting job to %s: channel=%s", engine_id, body.channel)

    async with get_leonidas_client() as client:
        try:
            return await client.submit_job(
                url=body.url,
                channel=body.channel,
                media_type=body.media_type,
                async_mode=body.async_mode,
            )
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


# ── Job lifecycle actions ──────────────────────────────────────────────────────

class UpdateCaptionRequest(BaseModel):
    caption: str = Field(..., description="New caption text")


class RejectJobRequest(BaseModel):
    reason: str = Field("", description="Rejection reason")


@router.patch(
    "/{engine_id}/jobs/{item_id}/caption",
    dependencies=[Depends(_verify_nexus_token)],
    summary="Update job caption (WRITE — requires auth)",
)
async def update_caption(
    body: UpdateCaptionRequest,
    engine_id: str = Path(...),
    item_id: str = Path(...),
):
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")
    async with get_leonidas_client() as client:
        try:
            return await client.update_caption(item_id, body.caption)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/{engine_id}/jobs/{item_id}/approve",
    dependencies=[Depends(_verify_nexus_token)],
    summary="Approve job for publishing (WRITE — requires auth)",
)
async def approve_job(engine_id: str = Path(...), item_id: str = Path(...)):
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")
    async with get_leonidas_client() as client:
        try:
            return await client.approve_job(item_id)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/{engine_id}/jobs/{item_id}/reject",
    dependencies=[Depends(_verify_nexus_token)],
    summary="Reject a job (WRITE — requires auth)",
)
async def reject_job(
    body: RejectJobRequest,
    engine_id: str = Path(...),
    item_id: str = Path(...),
):
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")
    async with get_leonidas_client() as client:
        try:
            return await client.reject_job(item_id, body.reason)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/{engine_id}/jobs/{item_id}/rerender",
    status_code=202,
    dependencies=[Depends(_verify_nexus_token)],
    summary="Re-render a job (WRITE — requires auth)",
)
async def rerender_job(engine_id: str = Path(...), item_id: str = Path(...)):
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")
    async with get_leonidas_client() as client:
        try:
            return await client.rerender_job(item_id)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


# ── Discovery proxy ────────────────────────────────────────────────────────────

@router.post("/{engine_id}/discovery/search", summary="Discovery search (proxied to LEONIDAS)")
async def discovery_search(body: dict, engine_id: str = Path(...)):
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")
    async with get_leonidas_client() as client:
        try:
            return await client.discovery_search(body)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/{engine_id}/discovery/import",
    status_code=202,
    dependencies=[Depends(_verify_nexus_token)],
    summary="Discovery import (WRITE — requires auth)",
)
async def discovery_import(body: dict, engine_id: str = Path(...)):
    _engine_or_404(engine_id)
    if engine_id != "leonidas":
        raise HTTPException(status_code=501, detail="Engine not supported yet.")
    async with get_leonidas_client() as client:
        try:
            return await client.discovery_import(body)
        except LeonidasUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except LeonidasAuthError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
