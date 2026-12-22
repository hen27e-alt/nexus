"""NEXUS → CRM routes.

Exposes CRM data and notifications through NEXUS so the control plane
can query leads and push job-completion events to the CRM panel.
All endpoints require: Authorization: Bearer <NEXUS_AUTH_TOKEN>
"""
from __future__ import annotations

import hmac
import logging

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from nexus.backend.clients.crm import (
    CrmAuthError,
    CrmDisabledError,
    CrmUnavailableError,
    get_crm_client,
)
from nexus.backend.config import get_settings

router = APIRouter(prefix="/crm", tags=["crm"])
logger = logging.getLogger(__name__)
_bearer = HTTPBearer(auto_error=True)


def _require_token(credentials: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    if not hmac.compare_digest(credentials.credentials, get_settings().nexus_auth_token):
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


def _crm_error(exc: Exception) -> HTTPException:
    if isinstance(exc, CrmDisabledError):
        return HTTPException(status_code=503, detail="CRM not configured. Set CRM_WEBHOOK_URL in .env.")
    if isinstance(exc, CrmUnavailableError):
        return HTTPException(status_code=503, detail=f"CRM unreachable: {exc}")
    if isinstance(exc, CrmAuthError):
        return HTTPException(status_code=502, detail=f"CRM auth error: {exc}")
    logger.debug("Unexpected CRM error: %s", exc)
    return HTTPException(status_code=502, detail="CRM request failed.")


class NotifyRequest(BaseModel):
    event: str = Field(..., min_length=1, max_length=100)
    job_id: str | None = Field(default=None, max_length=200)
    engine: str = Field(default="nexus", max_length=50)
    payload: dict = Field(default_factory=dict)


@router.get("/health", dependencies=[Depends(_require_token)])
async def crm_health():
    """Proxy GET /health from CRM Firebase Function."""
    try:
        async with get_crm_client() as client:
            return await client.health()
    except Exception as exc:
        raise _crm_error(exc) from exc


@router.get("/leads/summary", dependencies=[Depends(_require_token)])
async def crm_leads_summary():
    """Get lead counts for the last 7 days from CRM."""
    try:
        async with get_crm_client() as client:
            return await client.leads_summary()
    except Exception as exc:
        raise _crm_error(exc) from exc


@router.post("/notify", dependencies=[Depends(_require_token)])
async def crm_notify(body: NotifyRequest):
    """Push a NEXUS event notification to the CRM panel."""
    try:
        async with get_crm_client() as client:
            return await client.notify(
                event=body.event,
                job_id=body.job_id,
                engine=body.engine,
                payload=body.payload,
            )
    except Exception as exc:
        raise _crm_error(exc) from exc
