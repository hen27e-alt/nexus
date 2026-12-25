"""
Transparent reverse proxy for NEXUS-managed engines.

Routes  (no NEXUS auth required — each engine enforces its own auth):
  * → /leonidas/{path}  →  internal LEONIDAS port
  * → /alpha/{path}     →  internal ALPHA port
  * → /zula/{path}      →  internal ZULA port

Falls back to the config base URL when ServiceManager hasn't started
the engine (manual external launch on its original port).
"""
from __future__ import annotations

import logging

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response

from nexus.backend.config import get_settings
from nexus.backend.services.manager import get_live_url

logger = logging.getLogger(__name__)
router = APIRouter(tags=["engine-proxy"])

_PROXY_TIMEOUT = 60.0
_DROP_HEADERS = {"host", "content-length", "transfer-encoding", "connection"}
_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]


def _resolve_base(service: str) -> str:
    """Return the best-known base URL for a service."""
    live = get_live_url(service)
    if live:
        return live
    s = get_settings()
    fallback = {
        "leonidas": s.leonidas_base_url,
        "alpha": s.alpha_base_url,
        "zula": s.zula_base_url,
    }
    url = fallback.get(service, "")
    if not url:
        raise HTTPException(status_code=503, detail=f"{service} is not configured.")
    return url


async def _proxy(request: Request, service: str, path: str) -> Response:
    base = _resolve_base(service)
    target = f"{base.rstrip('/')}/{path}" if path else base
    if request.url.query:
        target = f"{target}?{request.url.query}"

    headers = {k: v for k, v in request.headers.items() if k.lower() not in _DROP_HEADERS}
    body = await request.body()

    try:
        async with httpx.AsyncClient(timeout=_PROXY_TIMEOUT) as client:
            resp = await client.request(
                method=request.method,
                url=target,
                headers=headers,
                content=body,
            )
        resp_headers = {
            k: v for k, v in resp.headers.items()
            if k.lower() not in {"transfer-encoding", "connection"}
        }
        return Response(
            content=resp.content,
            status_code=resp.status_code,
            headers=resp_headers,
            media_type=resp.headers.get("content-type"),
        )
    except (httpx.ConnectError, httpx.TimeoutException) as exc:
        logger.warning("[engine-proxy] %s unreachable: %s", service, exc)
        raise HTTPException(status_code=503, detail=f"{service} is not reachable.")


@router.api_route("/leonidas", methods=_METHODS, include_in_schema=False)
async def leonidas_proxy_root(request: Request):
    return await _proxy(request, "leonidas", "")

@router.api_route("/leonidas/{path:path}", methods=_METHODS, include_in_schema=False)
async def leonidas_proxy(request: Request, path: str):
    return await _proxy(request, "leonidas", path)


@router.api_route("/alpha", methods=_METHODS, include_in_schema=False)
async def alpha_proxy_root(request: Request):
    return await _proxy(request, "alpha", "")

@router.api_route("/alpha/{path:path}", methods=_METHODS, include_in_schema=False)
async def alpha_proxy(request: Request, path: str):
    return await _proxy(request, "alpha", path)


@router.api_route("/zula", methods=_METHODS, include_in_schema=False)
async def zula_proxy_root(request: Request):
    return await _proxy(request, "zula", "")

@router.api_route("/zula/{path:path}", methods=_METHODS, include_in_schema=False)
async def zula_proxy(request: Request, path: str):
    return await _proxy(request, "zula", path)
