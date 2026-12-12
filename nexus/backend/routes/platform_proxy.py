"""Platform embedding proxy — serves platform UIs through the NEXUS gateway.

Platforms (LEONIDAS, etc.) run on their own ports locally.
This proxy re-serves each platform's Studio HTML at a NEXUS path so the
browser stays on port 7700 and all fetch calls go through the studio proxy.
"""
from __future__ import annotations

import logging

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse

from nexus.backend.config import get_settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/platforms", tags=["platform-proxy"])

_TIMEOUT = 10.0


@router.get("/leonidas", response_class=HTMLResponse, include_in_schema=False)
async def leonidas_studio():
    """Proxy LEONIDAS Studio HTML so it loads from NEXUS port 7700.

    Because the page detects port 7700 and routes all API calls through NEXUS,
    the browser never needs to talk directly to LEONIDAS (port 8700).
    """
    settings = get_settings()
    base_url = str(settings.leonidas_base_url).rstrip("/")
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(f"{base_url}/studio")
            r.raise_for_status()
            return HTMLResponse(content=r.text, status_code=200)
    except httpx.ConnectError:
        logger.warning("LEONIDAS unreachable when serving embedded studio")
        raise HTTPException(
            status_code=503,
            detail="LEONIDAS אינו פועל כרגע. הפעל leonidas serve ונסה שוב.",
        )
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"LEONIDAS החזיר שגיאה {exc.response.status_code}",
        )
    except Exception as exc:
        logger.error("Platform proxy error: %s", exc)
        raise HTTPException(status_code=502, detail="שגיאת גישה לפלטפורמה")
