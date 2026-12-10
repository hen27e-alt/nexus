"""NEXUS platform directory and AI Director planning endpoints."""
from __future__ import annotations

import hmac

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from nexus.backend.config import get_settings
from nexus.backend.orchestration.director import create_production_plan
from nexus.backend.orchestration.platforms import get_platform_registry

router = APIRouter(prefix="/orchestrator", tags=["orchestration"])
_bearer = HTTPBearer(auto_error=True)


def _require_token(credentials: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    expected = get_settings().nexus_auth_token
    if not hmac.compare_digest(credentials.credentials, expected):
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


class PlanRequest(BaseModel):
    idea: str = Field(..., min_length=5, max_length=12000)
    requested_output: str | None = Field(default=None, max_length=200)


@router.get("/platforms")
async def list_platforms():
    """Return the known platform directory and each platform's configuration state."""
    return {"platforms": get_platform_registry().list_all()}


@router.get("/capabilities")
async def list_capabilities():
    """Return a normalized capability-to-platform map."""
    registry = get_platform_registry()
    capabilities = sorted({cap for item in registry.list_all() for cap in item["capabilities"]})
    return {"capabilities": {
        capability: registry.candidates_for(capability) for capability in capabilities
    }}


@router.post("/plans", dependencies=[Depends(_require_token)])
async def create_plan(body: PlanRequest):
    """Create a zero-spend production plan. Does not dispatch or execute jobs."""
    return create_production_plan(body.idea, body.requested_output)
