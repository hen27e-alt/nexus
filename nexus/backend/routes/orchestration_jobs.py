"""Authenticated durable job management and dispatch for independent NEXUS engines."""

from __future__ import annotations

import hmac
from datetime import datetime, timezone
from typing import Any, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator
from starlette.responses import JSONResponse

from nexus.backend.clients.zula import (
    ZulaAuthError,
    ZulaRequestError,
    ZulaUnavailableError,
    get_zula_client,
)
from nexus.backend.config import get_settings
from nexus.backend.jobs.store import get_job_store
from nexus.backend.routes.orchestration import _require_local_browser

router = APIRouter(prefix="/orchestrator/jobs", tags=["orchestration-jobs"])
_bearer = HTTPBearer(auto_error=True)

SUPPORTED_ZULA_JOB_TYPES = {
    "creative.story",
    "creative.scene",
    "creative.character",
    "creative.dialogue",
}
TERMINAL_STATES = {"completed", "failed", "cancelled"}
VALID_STATUSES = {
    "awaiting_approval", "dispatching", "queued", "running",
    "completed", "failed", "cancelled", "dispatch_unknown",
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _require_token(credentials: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    expected = get_settings().nexus_auth_token
    if not hmac.compare_digest(credentials.credentials, expected):
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


class CreateOrchestrationJobRequest(BaseModel):
    engine_id: Literal["zula"] = "zula"
    job_type: str = Field(min_length=1, max_length=80)
    payload: dict[str, Any]
    priority: Literal["low", "normal", "high"] = "normal"

    @field_validator("job_type")
    @classmethod
    def supported_job_type(cls, value: str) -> str:
        if value not in SUPPORTED_ZULA_JOB_TYPES:
            raise ValueError("Unsupported ZULA job type.")
        return value

    @field_validator("payload")
    @classmethod
    def validate_payload(cls, value: dict[str, Any]) -> dict[str, Any]:
        brief = value.get("brief")
        if not isinstance(brief, str) or len(brief.strip()) < 3 or len(brief) > 12000:
            raise ValueError("payload.brief must contain between 3 and 12000 characters.")
        return value


def _job_or_404(job_id: str) -> dict[str, Any]:
    job = get_job_store().get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="NEXUS job not found.")
    return job


def _sync_remote_status(job: dict[str, Any], remote: dict[str, Any]) -> dict[str, Any]:
    remote_job_id = remote.get("jobId")
    if remote_job_id is not None and remote_job_id != job["job_id"]:
        return job
    remote_status = remote.get("status")
    if remote_status not in {"queued", "running", "completed", "failed", "cancelled"}:
        return job
    progress = remote.get("progress")
    if not isinstance(progress, int):
        progress = 100 if remote_status in TERMINAL_STATES else 50 if remote_status == "running" else 0
    progress = max(0, min(100, progress))
    completed_at = remote.get("completedAt") if remote_status in TERMINAL_STATES else None
    result_metadata = remote.get("resultMetadata")
    if not isinstance(result_metadata, dict):
        result_metadata = None
    if (job["status"] == remote_status and progress == job["progress"]
            and remote.get("progressMessage") == job["progress_message"]):
        return job
    return get_job_store().transition(
        job["job_id"],
        status=remote_status,
        now=_now(),
        event_type="job.status_synced",
        message=f"Status synchronized from ZULA: {remote_status}.",
        progress=progress,
        progress_message=remote.get("progressMessage") if isinstance(remote.get("progressMessage"), str) else None,
        result_ref=remote.get("resultRef") if isinstance(remote.get("resultRef"), str) else None,
        result_metadata=result_metadata,
        error_code=remote.get("errorCode") if isinstance(remote.get("errorCode"), str) else None,
        error_message=remote.get("errorMessage") if isinstance(remote.get("errorMessage"), str) else None,
        completed_at=completed_at,
    ) or job


@router.post("", status_code=202, dependencies=[Depends(_require_token)])
async def create_job(
    body: CreateOrchestrationJobRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=128),
):
    """Create a durable job record. Execution always waits for explicit approval."""
    correlation_id = str(uuid4())
    normalized_key = idempotency_key.strip() if idempotency_key and idempotency_key.strip() else None
    job, created = get_job_store().create(
        engine_id=body.engine_id,
        job_type=body.job_type,
        payload=body.payload,
        priority=body.priority,
        correlation_id=correlation_id,
        idempotency_key=normalized_key,
        now=_now(),
    )
    if not created and (
        job["engine_id"] != body.engine_id
        or job["job_type"] != body.job_type
        or job["payload"] != body.payload
        or job["priority"] != body.priority
    ):
        raise HTTPException(status_code=409, detail="Idempotency-Key was already used for a different job request.")
    response = {
        "job": job,
        "created": created,
        "approval_required": True,
        "next_action": f"/orchestrator/jobs/{job['job_id']}/approve",
    }
    return JSONResponse(status_code=202 if created else 200, content=response)


@router.get("", dependencies=[Depends(_require_token)])
async def list_jobs(
    status: str | None = Query(default=None),
    engine_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    if status and status not in VALID_STATUSES:
        raise HTTPException(status_code=422, detail="Unsupported job status.")
    if engine_id and engine_id != "zula":
        raise HTTPException(status_code=422, detail="Unsupported engine filter.")
    return get_job_store().list(status=status, engine_id=engine_id, limit=limit, offset=offset)


@router.get("/{job_id}/events", dependencies=[Depends(_require_token)])
async def job_events(job_id: str):
    _job_or_404(job_id)
    return {"events": get_job_store().events(job_id)}


@router.get("/{job_id}", dependencies=[Depends(_require_token)])
async def get_job(job_id: str):
    job = _job_or_404(job_id)
    if job["engine_job_id"] and job["status"] not in TERMINAL_STATES:
        try:
            async with get_zula_client() as client:
                remote = await client.get_job(job["engine_job_id"])
            job = _sync_remote_status(job, remote)
        except (ZulaUnavailableError, ZulaAuthError, ZulaRequestError):
            # Status reads remain available from the durable local record when ZULA is down.
            pass
    return {"job": job}


@router.post("/{job_id}/approve", dependencies=[Depends(_require_token)])
async def approve_job(job_id: str):
    job = _job_or_404(job_id)
    if not get_settings().nexus_allow_paid_zula_jobs:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "paid_zula_dispatch_disabled",
                "message": "ZULA dispatch is disabled by the zero-spend policy. Review provider costs, then explicitly set NEXUS_ALLOW_PAID_ZULA_JOBS=true.",
            },
        )
    store = get_job_store()
    job = store.claim_for_dispatch(job_id, _now())
    if job is None:
        latest = _job_or_404(job_id)
        raise HTTPException(status_code=409, detail=f"Job cannot be approved from status '{latest['status']}'.")
    try:
        async with get_zula_client() as client:
            accepted = await client.submit_job(
                job_type=job["job_type"],
                nexus_job_id=job_id,
                correlation_id=job["correlation_id"],
                payload=job["payload"],
                priority=job["priority"],
            )
    except ZulaUnavailableError:
        store.transition(
            job_id, status="dispatch_unknown", now=_now(),
            event_type="job.dispatch_outcome_unknown",
            message="ZULA connection timed out; remote acceptance is unknown. Automatic retry is disabled to prevent duplicate work.",
            error_code="DISPATCH_OUTCOME_UNKNOWN",
            error_message="ZULA did not confirm whether the job was accepted. Reconcile before retrying.",
        )
        raise HTTPException(
            status_code=503,
            detail={"code": "dispatch_outcome_unknown", "job_id": job_id,
                    "message": "ZULA did not confirm acceptance. Do not submit again until this job is reconciled."},
        )
    except ZulaAuthError as exc:
        store.transition(
            job_id, status="failed", now=_now(),
            event_type="job.dispatch_rejected",
            message="ZULA rejected the NEXUS service identity.",
            error_code="ENGINE_AUTH_FAILED", error_message=str(exc),
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except ZulaRequestError as exc:
        store.transition(
            job_id, status="failed", now=_now(),
            event_type="job.dispatch_rejected",
            message=f"ZULA rejected the job with HTTP {exc.status_code}.",
            error_code="ENGINE_REJECTED", error_message=str(exc),
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    engine_job_id = accepted.get("engineJobId")
    if not isinstance(engine_job_id, str) or not engine_job_id:
        store.transition(
            job_id, status="dispatch_unknown", now=_now(),
            event_type="job.dispatch_response_invalid",
            message="ZULA response did not include engineJobId; remote acceptance cannot be confirmed.",
            error_code="INVALID_ENGINE_RESPONSE",
            error_message="ZULA returned an invalid job acceptance response.",
        )
        raise HTTPException(status_code=502, detail="ZULA returned an invalid job acceptance response.")

    updated = store.transition(
        job_id, status="queued", now=_now(),
        event_type="job.dispatched",
        message="ZULA accepted the job and returned an engine job ID.",
        engine_job_id=engine_job_id,
        progress=0,
        progress_message="Waiting for a ZULA worker.",
    )
    return {"job": updated, "engine_response": {"status": accepted.get("status", "queued")}}


@router.post("/{job_id}/cancel", dependencies=[Depends(_require_token)])
async def cancel_job(job_id: str):
    job = _job_or_404(job_id)
    if job["status"] == "awaiting_approval":
        updated = get_job_store().transition(
            job_id, status="cancelled", now=_now(),
            event_type="job.cancelled",
            message="Job cancelled before dispatch.",
            completed_at=_now(),
        )
        return {"job": updated}
    if job["status"] != "queued" or not job["engine_job_id"]:
        raise HTTPException(status_code=409, detail="Only awaiting-approval or queued jobs can be cancelled.")
    try:
        async with get_zula_client() as client:
            await client.cancel_job(job["engine_job_id"])
    except ZulaRequestError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ZulaUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail="ZULA did not confirm cancellation. Refresh the job before retrying.",
        ) from exc
    except ZulaAuthError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    updated = get_job_store().transition(
        job_id, status="cancelled", now=_now(),
        event_type="job.cancelled",
        message="Queued job cancellation confirmed by ZULA.",
        completed_at=_now(),
    )
    return {"job": updated}


# Browser-safe local endpoints: same-origin Studio calls never receive the NEXUS bearer token.
local_router = APIRouter(prefix="/orchestrator/local/jobs", tags=["local-jobs"])


@local_router.post("", status_code=202, dependencies=[Depends(_require_local_browser)])
async def create_local_job(
    body: CreateOrchestrationJobRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=128),
):
    return await create_job(body, idempotency_key)


@local_router.get("", dependencies=[Depends(_require_local_browser)])
async def list_local_jobs(
    status: str | None = Query(default=None),
    engine_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    return await list_jobs(status, engine_id, limit, offset)


@local_router.get("/{job_id}/events", dependencies=[Depends(_require_local_browser)])
async def local_job_events(job_id: str):
    return await job_events(job_id)


@local_router.get("/{job_id}", dependencies=[Depends(_require_local_browser)])
async def get_local_job(job_id: str):
    return await get_job(job_id)


@local_router.post("/{job_id}/approve", dependencies=[Depends(_require_local_browser)])
async def approve_local_job(job_id: str):
    return await approve_job(job_id)


@local_router.post("/{job_id}/cancel", dependencies=[Depends(_require_local_browser)])
async def cancel_local_job(job_id: str):
    return await cancel_job(job_id)
