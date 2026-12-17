"""Home security panel — polls local network devices via Home Assistant or generic HTTP.

Supported backends (configure via .env):
  HOME_ASSISTANT_URL=http://192.168.1.x:8123
  HOME_ASSISTANT_TOKEN=long_lived_access_token
  HOME_CAMERAS=192.168.1.100,192.168.1.101   (optional, comma-separated IPs)

If HOME_ASSISTANT_URL is not set, returns status="not_configured" so the
frontend shows the setup wizard. All endpoints require the NEXUS bearer token:
home-security data and alarm controls must never be exposed based on Origin alone.
"""
from __future__ import annotations

import hmac
import logging
import os
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from nexus.backend.config import get_settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/home", tags=["home-security"])
_bearer = HTTPBearer(auto_error=True)


def _require_token(credentials: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    expected = get_settings().nexus_auth_token
    if not hmac.compare_digest(credentials.credentials, expected):
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


_HA_URL   = (os.getenv("HOME_ASSISTANT_URL", "") or "").rstrip("/")
_HA_TOKEN = os.getenv("HOME_ASSISTANT_TOKEN", "")
_CAMERAS  = [c.strip() for c in os.getenv("HOME_CAMERAS", "").split(",") if c.strip()]
_TIMEOUT  = 5.0


def _ha_headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {_HA_TOKEN}", "Content-Type": "application/json"}


async def _ha_get(path: str) -> Any:
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        r = await client.get(f"{_HA_URL}/api/{path}", headers=_ha_headers())
        r.raise_for_status()
        return r.json()


async def _ha_post(path: str, payload: dict) -> Any:
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        r = await client.post(f"{_HA_URL}/api/{path}", headers=_ha_headers(), json=payload)
        r.raise_for_status()
        return r.json()


@router.get("/status", dependencies=[Depends(_require_token)])
async def home_status():
    """Return full home security status from Home Assistant."""
    if not _HA_URL:
        return {
            "status": "not_configured",
            "message": "הגדר HOME_ASSISTANT_URL ו-HOME_ASSISTANT_TOKEN בקובץ .env",
            "cameras": [],
            "sensors": [],
            "alarm": None,
        }

    try:
        states = await _ha_get("states")
    except httpx.ConnectError:
        raise HTTPException(503, detail="לא ניתן להתחבר ל-Home Assistant. בדוק שהוא פועל ברשת.")
    except httpx.HTTPStatusError as exc:
        raise HTTPException(502, detail=f"Home Assistant החזיר {exc.response.status_code}")

    sensors, alarm, cameras = [], None, []

    for s in states:
        entity_id: str = s.get("entity_id", "")
        state_val: str = s.get("state", "")
        attrs: dict = s.get("attributes", {})
        name: str = attrs.get("friendly_name", entity_id)

        if entity_id.startswith("binary_sensor.") and "motion" in entity_id:
            sensors.append({"id": entity_id, "name": name, "active": state_val == "on", "type": "motion"})
        elif entity_id.startswith("binary_sensor.") and any(k in entity_id for k in ("door", "window", "contact")):
            sensors.append({"id": entity_id, "name": name, "active": state_val == "on", "type": "contact"})
        elif entity_id.startswith("alarm_control_panel."):
            alarm = {"id": entity_id, "name": name, "state": state_val}
        elif entity_id.startswith("camera."):
            cameras.append({"id": entity_id, "name": name, "stream": f"/home/camera/{entity_id.split('.', 1)[1]}"})

    if not cameras and _CAMERAS:
        cameras = [
            {"id": f"cam_{i}", "name": f"מצלמה {i+1} ({ip})", "stream": f"rtsp://{ip}"}
            for i, ip in enumerate(_CAMERAS)
        ]

    return {"status": "ok", "alarm": alarm, "sensors": sensors, "cameras": cameras[:8]}


class ArmRequest(BaseModel):
    action: str
    code: str = ""


@router.post("/arm", dependencies=[Depends(_require_token)])
async def arm_alarm(req: ArmRequest):
    """Send an arm/disarm command to the Home Assistant alarm panel."""
    if not _HA_URL:
        raise HTTPException(503, detail="Home Assistant לא מוגדר")

    allowed = {"arm_away", "arm_home", "arm_night", "disarm"}
    if req.action not in allowed:
        raise HTTPException(400, detail="פעולה לא חוקית")

    try:
        states = await _ha_get("states")
        alarm_id = next(
            (s["entity_id"] for s in states if s["entity_id"].startswith("alarm_control_panel.")),
            None,
        )
        if not alarm_id:
            raise HTTPException(404, detail="לא נמצא לוח אזעקה ב-Home Assistant")

        payload: dict[str, Any] = {"entity_id": alarm_id}
        if req.code:
            payload["code"] = req.code

        await _ha_post(f"services/alarm_control_panel/{req.action}", payload)
        return {"ok": True, "action": req.action, "entity_id": alarm_id}
    except httpx.ConnectError:
        raise HTTPException(503, detail="לא ניתן להתחבר ל-Home Assistant")
